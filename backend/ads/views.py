"""Endpoints de publicidad.

- ViajAR (público, en el esquema public): /api/viajar/v1/hoteles/ y /api/viajar/v1/eventos/  → docs/VIAJAR.md
- Panel del hotel (JWT): /api/h/<slug>/ads/...
"""
import hmac
from datetime import date, timedelta

from django.conf import settings
from django.db import transaction
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from inventory.auth import IsHotelStaff

from . import services
from .models import AdCampaign, AdPlan


def _base_url(request):
    return (getattr(settings, "HOSTELAR_PUBLIC_URL", "") or request.build_absolute_uri("/")).rstrip("/")


def _bearer_ok(request):
    expected = getattr(settings, "VIAJAR_TOKEN", "")
    got = request.headers.get("Authorization", "")
    return bool(expected) and hmac.compare_digest(got, f"Bearer {expected}")


def _date(v):
    try:
        return date.fromisoformat(str(v)[:10]) if v else None
    except ValueError:
        return None


def _float(v):
    try:
        return float(v) if v not in (None, "") else None
    except ValueError:
        return None


@api_view(["GET"])
@permission_classes([AllowAny])
@authentication_classes([])
def viajar_hoteles(request):
    q = request.query_params
    ci, co = _date(q.get("desde")), _date(q.get("hasta"))
    if (ci or co) and not (ci and co and co > ci):
        return Response({"detail": "desde y hasta deben ser fechas YYYY-MM-DD y hasta > desde."}, status=400)
    try:
        guests = max(1, min(int(q.get("huespedes") or 1), 30))
        limit = int(q.get("limite") or 6)
    except ValueError:
        return Response({"detail": "huespedes y limite deben ser números."}, status=400)
    city, lat, lon = (q.get("ciudad") or "").strip()[:80], _float(q.get("lat")), _float(q.get("lon"))
    if not city and (lat is None or lon is None):
        return Response({"detail": "Indicá ciudad o lat y lon."}, status=400)
    data = services.search(city=city, lat=lat, lon=lon, check_in=ci, check_out=co, guests=guests,
                           origin=q.get("origen"), limit=limit, sponsored=q.get("patrocinados", "1") != "0",
                           count=q.get("contar", "1") != "0", base_url=_base_url(request))
    return Response(data)


@api_view(["POST"])
@permission_classes([AllowAny])
@authentication_classes([])
def viajar_eventos(request):
    if not _bearer_ok(request):
        return Response({"detail": "Token inválido."}, status=401)
    d = request.data if isinstance(request.data, dict) else {}
    events = d.get("eventos")
    if events is None and d.get("tipo"):
        events = [d]
    if not isinstance(events, list) or not events or len(events) > 500:
        return Response({"detail": "Mandá «eventos» con entre 1 y 500 elementos."}, status=400)
    ok, dup, errors = services.ingest(d.get("origen") or (events[0].get("origen") if isinstance(events[0], dict) else ""), events)
    body = {"aceptados": ok, "duplicados": dup}
    if errors:
        body["rechazados"] = errors
    return Response(body, status=202)


@api_view(["POST"])
@permission_classes([AllowAny])
@authentication_classes([])
def track(request, slug):
    """Eventos del propio frontend de Hostelar (visita a la ficha con ?origen=...&imp=...). Sin clave, 1 por día y navegador."""
    from tenants.models import Hotel
    h = Hotel.objects.filter(slug=slug, is_published=True).first()
    d = request.data if isinstance(request.data, dict) else {}
    kind = d.get("tipo")
    if not h or kind not in ("vista", "clic"):
        return Response({"detail": "Evento inválido."}, status=400)
    imp = services.read_impression(d.get("imp"))
    origin = services.clean_origin(d.get("origen") or (imp or {}).get("o") or "hostelar")
    visitor = str(d.get("visitante") or request.META.get("REMOTE_ADDR", ""))[:64]
    if services.claim_once("web", kind, visitor, h.slug, origin, day=date.today()):
        services.record(h, kind, origin, (imp or {}).get("c") or h.city, bool(imp and imp.get("h") == h.slug and imp.get("s")))
    return Response(status=204)


# ---------------------------------------------------------------- panel del hotel
def plan_dict(p):
    return {"code": p.code, "name": p.name, "description": p.description, "price": str(p.price), "currency": p.currency,
            "priority": p.priority, "max_cities": p.max_cities, "channels": p.channels, "badge": p.badge, "features": p.features}


def campaign_dict(c):
    return {"id": c.id, "plan": plan_dict(c.plan), "cities": c.cities, "promo_text": c.promo_text, "status": c.status,
            "status_label": c.get_status_display(), "running": c.is_running(), "starts_on": c.starts_on, "ends_on": c.ends_on,
            "created_at": c.created_at}


def _hotel(request):
    from tenants.models import Hotel
    return Hotel.objects.get(pk=request.tenant.pk)


@api_view(["GET"])
@permission_classes([IsHotelStaff])
def panel(request):
    h = _hotel(request)
    return Response({"plans": [plan_dict(p) for p in AdPlan.objects.filter(is_active=True)],
                     "campaigns": [campaign_dict(c) for c in h.campaigns.select_related("plan")[:20]],
                     "city": h.city})


def _clean_cities(raw, plan, fallback):
    cities = [str(c).strip()[:80] for c in (raw if isinstance(raw, list) else []) if str(c).strip()]
    cities = list(dict.fromkeys(cities)) or ([fallback] if fallback else [])
    if not cities:
        return None, "Indicá al menos una ciudad (o cargá la ciudad del hotel en Mi marca)."
    if len(cities) > plan.max_cities:
        return None, f"El plan {plan.name} permite hasta {plan.max_cities} ciudad(es)."
    return cities, None


@api_view(["POST"])
@permission_classes([IsHotelStaff])
def request_plan(request):
    """El hotel pide un plan: queda «solicitada» y se abre un ticket en el Hub para cobrarla y activarla."""
    h = _hotel(request)
    d = request.data
    plan = AdPlan.objects.filter(code=d.get("plan"), is_active=True).first()
    if not plan:
        return Response({"detail": "Elegí un plan."}, status=400)
    if h.campaigns.filter(status="solicitada").exists():
        return Response({"detail": "Ya tenés un pedido en curso. Te contactamos para el pago."}, status=409)
    cities, err = _clean_cities(d.get("cities"), plan, h.city)
    if err:
        return Response({"detail": err}, status=400)
    with transaction.atomic():
        c = AdCampaign.objects.create(hotel=h, plan=plan, cities=cities, promo_text=str(d.get("promo_text") or "")[:80])
    from tenants import corex
    corex.ticket_publicidad(h, c, request.user)
    return Response(campaign_dict(c), status=201)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsHotelStaff])
def campaign(request, pk):
    c = AdCampaign.objects.select_related("plan").filter(pk=pk, hotel_id=request.tenant.pk).first()
    if not c:
        return Response({"detail": "No encontrada."}, status=404)
    if request.method == "DELETE":
        if c.status != "solicitada":
            return Response({"detail": "Solo se puede cancelar un pedido que todavía no se activó."}, status=400)
        c.status = "cancelada"
        c.save()
        return Response(campaign_dict(c))
    d = request.data
    if "promo_text" in d:
        c.promo_text = str(d["promo_text"] or "")[:80]
    if "cities" in d:
        cities, err = _clean_cities(d["cities"], c.plan, "")
        if err:
            return Response({"detail": err}, status=400)
        c.cities = cities
    action = d.get("action")
    if action == "pause" and c.status == "activa":
        c.status = "pausada"
    elif action == "resume" and c.status == "pausada":
        c.status = "activa"
    elif action:
        return Response({"detail": "Acción no válida para el estado actual."}, status=400)
    c.save()
    return Response(campaign_dict(c))


@api_view(["GET"])
@permission_classes([IsHotelStaff])
def metrics(request):
    d1 = _date(request.query_params.get("to")) or date.today()
    d0 = _date(request.query_params.get("from")) or d1 - timedelta(days=29)
    if d1 < d0 or (d1 - d0).days > 366:
        return Response({"detail": "Rango inválido (máximo un año)."}, status=400)
    return Response(services.stats(_hotel(request), d0, d1))
