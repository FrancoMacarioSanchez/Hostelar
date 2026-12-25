"""
Integración de Hostelar con el CoreX Hub (ganchos de corex_agent, contrato docs/API_SAAS.md del Hub y docs/HUB.md).

- crear_tenant:   Hotel (esquema h_<slug>) dado de alta desde el Hub
- crear_admin:    dueño sin contraseña + link para definirla (devuelto al Hub)
- cambiar_estado: suspender (despublica y bloquea el panel con 402) o reactivar
- recolectar:     métricas diarias para el Hub (reservas, ocupación y publicidad)
- ticket_publicidad: avisa al Hub que un hotel pidió un plan de publicidad
"""
import json
import logging
import re
import urllib.request
from datetime import datetime, time, timedelta

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.db.models import Sum
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from .models import Domain, Hotel

logger = logging.getLogger("corex")


def _slug(texto):
    s = re.sub(r"[^a-z0-9-]", "", re.sub(r"[\s_]+", "-", str(texto or "").lower()))[:40].strip("-")
    return s


def crear_tenant(datos):
    schema = datos["schema_name"]
    cliente = datos.get("cliente") or {}
    nombre = (datos.get("nombre") or cliente.get("empresa") or cliente.get("nombre") or schema)[:120]
    slug = _slug(datos.get("slug") or nombre) or _slug(schema)
    if len(slug) < 3 or slug in settings.RESERVED_SLUGS:
        slug = _slug(schema)
    base, i = slug, 2
    while Hotel.objects.filter(slug=slug).exists():
        slug, i = f"{base[:36]}-{i}", i + 1
    hotel = Hotel(schema_name=schema, slug=slug, name=nombre, city=(datos.get("ciudad") or cliente.get("ciudad") or "")[:80],
                  contact_email=cliente.get("email") or "")
    hotel.save()  # crea el esquema y migra
    Domain.objects.create(domain=f"{slug}.hostelar.local", tenant=hotel, is_primary=True)
    return hotel


def link_definir(user):
    base = getattr(settings, "HOSTELAR_PUBLIC_URL", "").rstrip("/")
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    return f"{base}/definir/{uid}/{default_token_generator.make_token(user)}"


def crear_admin(hotel, admin):
    from accounts.models import User
    email = (admin.get("email") or admin.get("username") or "").strip().lower()
    if not email:
        return {}
    u = User.objects.filter(username=email).first()
    if u and u.hotel_id != hotel.pk:
        return {"advertencias": [f"El usuario {email} ya pertenece a otro hotel."]}
    if not u:
        u = User(username=email, email=email, hotel=hotel, role="owner", first_name=(admin.get("nombre") or "")[:30])
        u.set_unusable_password()
        u.save()
    return {"link_definir_contrasena": link_definir(u)}


def cambiar_estado(hotel, estado, motivo):
    if estado in ("suspendido", "baja"):
        Hotel.objects.filter(pk=hotel.pk).update(is_published=False)
    # Al reactivar no se republica solo: lo decide el hotel desde Mi marca.


def recolectar(fecha):
    """Corre dentro del esquema del hotel. Contadores del día y niveles."""
    from django.db import connection

    from ads.models import AdStat
    from inventory.models import Bed, Booking, Guest, Room
    inicio = timezone.make_aware(datetime.combine(fecha, time.min))
    fin = timezone.make_aware(datetime.combine(fecha, time.max))
    creadas = Booking.objects.filter(created_at__range=(inicio, fin))
    ocupadas = Booking.objects.filter(status__in=Booking.ACTIVE + ["checked_out"], check_in__lte=fecha, check_out__gt=fecha).count()
    unidades = Room.objects.filter(is_active=True, kind=Room.PRIVATE).count() + \
        Bed.objects.filter(is_active=True, room__is_active=True, room__kind=Room.DORM).count()
    hotel = Hotel.objects.filter(schema_name=connection.schema_name).first()
    ads = {r["kind"]: r["n"] for r in AdStat.objects.filter(hotel=hotel, date=fecha).values("kind").annotate(n=Sum("count"))}
    return {
        "reservas_creadas": creadas.count(),
        "reservas_monto": float(creadas.aggregate(t=Sum("total"))["t"] or 0),
        "reservas_viajar": creadas.filter(source__in=["rumbo", "viajecitos"]).count(),
        "noches_ocupadas": ocupadas,
        "ocupacion_pct": round(ocupadas * 100 / unidades, 1) if unidades else 0,
        "unidades": unidades,
        "huespedes": Guest.objects.count(),
        "pub_impresiones": ads.get("impresion", 0),
        "pub_vistas": ads.get("vista", 0),
        "pub_clics": ads.get("clic", 0),
        "pub_reservas": ads.get("reserva", 0),
        "pub_campania_activa": int(any(c.is_running(fecha) for c in hotel.campaigns.all())) if hotel else 0,
    }


def ticket_publicidad(hotel, campaign, user):
    """Abre un ticket en el Hub para que el equipo cobre y active el plan. Si el Hub no está configurado, solo lo loguea."""
    hub, token = getattr(settings, "COREX_HUB_URL", ""), getattr(settings, "COREX_HUB_INGEST_TOKEN", "")
    payload = {
        "referencia": f"PUB-{campaign.pk}", "asunto": f"Publicidad: {hotel.name} pidió el plan {campaign.plan.name}",
        "descripcion": (f"Hotel {hotel.name} ({hotel.slug}) pidió el plan {campaign.plan.name} "
                        f"({campaign.plan.price} {campaign.plan.currency}/mes) para {', '.join(campaign.cities)}.\n"
                        f"Cobrar y activar: POST corex/v1/tenants/{hotel.schema_name}/publicidad/ "
                        f"{{\"accion\": \"activar\", \"campania\": {campaign.pk}}}"),
        "prioridad": "media", "categoria": "venta", "nombre": user.get_full_name() or user.username,
        "email": user.email, "tenant": hotel.schema_name,
    }
    if not (hub and token):
        logger.info("Pedido de publicidad sin Hub configurado: %s", payload["asunto"])
        return False
    try:
        req = urllib.request.Request(hub.rstrip("/") + "/api/v1/tickets/", data=json.dumps(payload).encode(), method="POST",
                                     headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=10).read()
        return True
    except Exception:  # noqa: BLE001 - el pedido queda guardado igual; el Hub lo ve en publicidad/campanias/
        logger.exception("No se pudo abrir el ticket de publicidad en el Hub")
        return False


def opinante(request):
    """COREX_OPINIONES_IDENTIDAD (corex_opiniones.py): quién opina."""
    u = request.user
    if not u.hotel_id:
        return None
    return {"usuario_id": u.pk, "usuario": u.email or u.username, "nombre": u.get_full_name(), "rol": u.get_role_display(),
            "desde": u.date_joined, "tenant": u.hotel.schema_name, "tenant_nombre": u.hotel.name}
