"""Endpoints de publicidad para el CoreX Hub (montados en /corex/v1/, token COREX_AGENT_TOKEN). Contrato: docs/HUB.md."""
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.http import JsonResponse

from corex_agent.views import _error, _tenant_o_404, api

from . import services
from .models import CHANNEL_CODES, AdCampaign, AdPlan
from .views import campaign_dict, plan_dict

PLAN_FIELDS = ["name", "description", "currency", "priority", "max_cities", "badge", "features", "is_active", "order"]


def _json(obj):
    return JsonResponse(obj, safe=False, json_dumps_params={"default": str})


def _fecha(v, default=None):
    try:
        return date.fromisoformat(str(v)[:10]) if v else default
    except ValueError:
        raise ValueError(f"Fecha inválida: {v}")


@api(["GET", "POST"])
def planes(request, datos):
    """GET lista los planes; POST crea o actualiza por `code` (precios y límites los define el Hub)."""
    if request.method == "POST":
        items = datos.get("planes") if isinstance(datos.get("planes"), list) else [datos]
        for p in items:
            code = str(p.get("code") or "").strip()
            if not code:
                return _error("Cada plan necesita code", 400)
            plan, _ = AdPlan.objects.get_or_create(code=code, defaults={"name": p.get("name") or code, "price": 0})
            for f in PLAN_FIELDS:
                if f in p:
                    setattr(plan, f, p[f])
            if "price" in p:
                try:
                    plan.price = Decimal(str(p["price"]))
                except InvalidOperation:
                    return _error(f"Precio inválido en {code}", 400)
            if "channels" in p:
                plan.channels = [c for c in p["channels"] if c in CHANNEL_CODES]
            plan.save()
    return _json({"planes": [{**plan_dict(p), "is_active": p.is_active} for p in AdPlan.objects.all()]})


@api(["GET"])
def campanias(request, datos):
    """Todas las campañas (filtro opcional ?estado=solicitada) para la bandeja del Hub."""
    qs = AdCampaign.objects.select_related("plan", "hotel")
    if request.GET.get("estado"):
        qs = qs.filter(status=request.GET["estado"])
    return _json({"campanias": [{**campaign_dict(c), "tenant": c.hotel.schema_name, "hotel": c.hotel.name,
                                  "referencia_hub": c.hub_ref} for c in qs[:500]]})


@api(["GET", "POST"])
def publicidad(request, datos, schema):
    hotel, err = _tenant_o_404(schema)
    if err:
        return err
    if request.method == "POST":
        try:
            c = _accion(hotel, datos)
        except ValueError as e:
            return _error(str(e), 400)
        return _json({"ok": True, "campania": campaign_dict(c)})
    hoy = date.today()
    return _json({"campanias": [campaign_dict(c) for c in hotel.campaigns.select_related("plan")[:50]],
                  "metricas_30_dias": services.stats(hotel, hoy - timedelta(days=29), hoy)["totals"]})


def _accion(hotel, d):
    """accion: crear | activar | renovar | pausar | reanudar | cancelar."""
    accion = d.get("accion")
    if accion == "crear":
        plan = AdPlan.objects.filter(code=d.get("plan")).first()
        if not plan:
            raise ValueError("Plan inexistente")
        cities = d.get("ciudades") or ([hotel.city] if hotel.city else [])
        if not cities:
            raise ValueError("Faltan ciudades")
        c = AdCampaign(hotel=hotel, plan=plan, cities=cities[: plan.max_cities], promo_text=str(d.get("promocion") or "")[:80])
        accion = "activar"
    else:
        c = hotel.campaigns.filter(pk=d.get("campania")).select_related("plan").first()
        if not c:
            raise ValueError("Campaña inexistente")
    if accion in ("activar", "renovar"):
        hoy = date.today()
        if accion == "renovar" and c.ends_on and c.ends_on >= hoy:
            desde = c.ends_on + timedelta(days=1)
        else:
            desde = _fecha(d.get("desde"), hoy)
        c.starts_on = c.starts_on if accion == "renovar" and c.starts_on else desde
        c.ends_on = _fecha(d.get("hasta"), desde + timedelta(days=int(d.get("dias") or 30) - 1))
        c.status = "activa"
    elif accion == "pausar":
        c.status = "pausada"
    elif accion == "reanudar":
        c.status = "activa"
    elif accion == "cancelar":
        c.status = "cancelada"
    else:
        raise ValueError("accion inválida")
    if d.get("referencia_hub"):
        c.hub_ref = str(d["referencia_hub"])[:40]
    c.save()
    return c
