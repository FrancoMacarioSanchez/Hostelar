"""Lógica de publicidad ViajAR: búsqueda de hoteles por ciudad, conteo de eventos y métricas."""
import hashlib
import math
import random
from datetime import date, timedelta
from decimal import Decimal

from django.core import signing
from django.db import IntegrityError, transaction
from django.db.models import F, Min, Sum
from django_tenants.utils import schema_context

from tenants.models import Hotel, norm_city

from .models import ORIGINS, AdCampaign, AdEventKey, AdStat

SALT = "viajar.impresion"
RADIUS_KM = 30
MAX_LIMIT = 20


def clean_origin(o):
    o = (o or "").strip().lower()
    return o if o in ORIGINS else "otro"


def record(hotel, kind, origin, city="", sponsored=False, n=1, day=None):
    """Suma n al contador diario. Seguro ante concurrencia (crea o incrementa)."""
    if n <= 0:
        return
    key = dict(hotel=hotel, date=day or date.today(), kind=kind, origin=clean_origin(origin),
               city=norm_city(city)[:80], sponsored=bool(sponsored))
    updated = AdStat.objects.filter(**key).update(count=F("count") + n)
    if updated:
        return
    try:
        with transaction.atomic():
            AdStat.objects.create(**key, count=n)
    except IntegrityError:
        AdStat.objects.filter(**key).update(count=F("count") + n)


def sign_impression(hotel, city, origin, sponsored, campaign_id=None):
    return signing.dumps({"h": hotel.slug, "c": norm_city(city), "o": clean_origin(origin), "s": int(bool(sponsored)),
                          "k": campaign_id, "d": date.today().isoformat()}, salt=SALT, compress=True)


def read_impression(token):
    if not token:
        return None
    try:
        return signing.loads(token, salt=SALT, max_age=60 * 60 * 24 * 30)
    except signing.BadSignature:
        return None


def claim_once(*parts, day):
    """True si la combinación no se había registrado ese día (idempotencia)."""
    raw = "|".join(str(p or "") for p in parts) + "|" + day.isoformat()
    try:
        with transaction.atomic():
            AdEventKey.objects.create(key=hashlib.sha256(raw.encode()).hexdigest(), date=day)
        return True
    except IntegrityError:
        return False


def purge_keys(days=40):
    AdEventKey.objects.filter(date__lt=date.today() - timedelta(days=days)).delete()


def running_campaigns(today=None):
    today = today or date.today()
    return [c for c in AdCampaign.objects.filter(status="activa").select_related("plan", "hotel") if c.is_running(today)]


def _km(lat1, lon1, lat2, lon2):
    p = math.pi / 180
    a = 0.5 - math.cos((lat2 - lat1) * p) / 2 + math.cos(lat1 * p) * math.cos(lat2 * p) * (1 - math.cos((lon2 - lon1) * p)) / 2
    return 12742 * math.asin(math.sqrt(a))


def _city_match(query_key, key):
    return bool(query_key and key and (query_key in key or key in query_key))


def _price_info(hotel, check_in=None, check_out=None, guests=1):
    """Precio desde (por noche) y disponibilidad, leyendo el esquema del hotel."""
    from inventory import services as inv
    from inventory.models import Bed, Room
    with schema_context(hotel.schema_name):
        if check_in and check_out:
            av = inv.availability(check_in, check_out, guests, enforce_min=True)["results"]
            prices = [Decimal(r["price_per_night"]) for r in av if "price_per_night" in r]
            prices += [Decimal(b["price_per_night"]) for r in av for b in r.get("available_beds", [])]
            return (min(prices) if prices else None), bool(av)
        rooms = Room.objects.filter(is_active=True)
        p1 = rooms.filter(kind=Room.PRIVATE).aggregate(m=Min("price"))["m"]
        beds = [b.effective_price for b in Bed.objects.filter(is_active=True, room__is_active=True).select_related("room")]
        prices = [p for p in [p1, *beds] if p is not None]
        return (min(prices) if prices else None), None


def search(city="", lat=None, lon=None, check_in=None, check_out=None, guests=1, origin="otro", limit=6,
           sponsored=True, count=True, base_url=""):
    """Hoteles publicados para una ciudad (o cerca de lat/lon): patrocinados primero, después orgánicos."""
    origin = clean_origin(origin)
    limit = max(1, min(int(limit or 6), MAX_LIMIT))
    qkey = norm_city(city)
    hotels = list(Hotel.objects.filter(is_published=True).exclude(schema_name="public"))
    if qkey:
        hotels = [h for h in hotels if _city_match(qkey, h.city_key)]
    elif lat is not None and lon is not None:
        hotels = [h for h in hotels if h.lat is not None and h.lon is not None
                  and _km(float(lat), float(lon), float(h.lat), float(h.lon)) <= RADIUS_KM]
    else:
        hotels = []
    ids = {h.id for h in hotels}
    promoted = {}
    if sponsored:
        channel = "hostelar" if origin in ("otro", "hostelar") else origin
        for c in running_campaigns():
            if c.hotel_id in ids and channel in (c.plan.channels or []) and \
                    (not qkey or any(_city_match(qkey, k) for k in c.city_keys)) and \
                    (qkey or c.hotel.city_key in c.city_keys):
                best = promoted.get(c.hotel_id)
                if not best or c.plan.priority > best.plan.priority:
                    promoted[c.hotel_id] = c
    # Patrocinados por prioridad del plan (rotación al azar entre iguales), después orgánicos
    pro = sorted([h for h in hotels if h.id in promoted], key=lambda h: (-promoted[h.id].plan.priority, random.random()))
    org = sorted([h for h in hotels if h.id not in promoted], key=lambda h: (-h.stars, -(h.rating or 0), h.name.lower()))
    chosen = (pro + org)[:limit]
    out = []
    for h in chosen:
        camp = promoted.get(h.id)
        price, available = _price_info(h, check_in, check_out, guests)
        token = sign_impression(h, city or h.city, origin, bool(camp), camp.id if camp else None)
        url = f"{base_url}/hotel/{h.slug}?origen={origin}&imp={token}"
        if check_in and check_out:
            url += f"&desde={check_in}&hasta={check_out}&huespedes={guests}"
        out.append({
            "id": h.slug, "nombre": h.name, "tipo": h.kind if h.kind in ("hotel", "hostel") else "otro",
            "ciudad": h.city, "direccion": h.address,
            "lat": float(h.lat) if h.lat is not None else None, "lon": float(h.lon) if h.lon is not None else None,
            "foto": _abs(h.cover_url or (h.gallery[0] if h.gallery else "") or h.logo_url, base_url),
            "logo": _abs(h.logo_url, base_url), "estrellas": h.stars, "descripcion_corta": h.tagline,
            "precio_desde": float(price) if price is not None else None, "moneda": h.currency,
            "disponible": available, "puntaje": float(h.rating) if h.rating is not None else None, "opiniones": h.reviews_count or None,
            "patrocinado": bool(camp), "etiqueta": camp.plan.badge if camp else "",
            "promocion": (camp.promo_text or None) if camp else None, "url": url, "impresion": token,
        })
        if count:
            record(h, "impresion", origin, city or h.city, bool(camp))
    return {"ciudad": city or (chosen[0].city if chosen else ""), "resultados": out}


def _abs(u, base):
    if not u:
        return None
    return u if u.startswith("http") or not base else base + u


def ingest(origin, events):
    """Eventos externos (Rumbo, Viajecitos). Devuelve (aceptados, duplicados, errores)."""
    from .models import KIND_CODES
    origin = clean_origin(origin)
    ok = dup = 0
    errors = []
    slugs = {str(e.get("hotel_id") or e.get("hotel") or "") for e in events if isinstance(e, dict)}
    hotels = {h.slug: h for h in Hotel.objects.filter(slug__in=slugs)}
    for i, e in enumerate(events):
        if not isinstance(e, dict):
            errors.append({"indice": i, "error": "Evento inválido."})
            continue
        kind = str(e.get("tipo") or "")
        h = hotels.get(str(e.get("hotel_id") or e.get("hotel") or ""))
        if kind not in KIND_CODES or not h:
            errors.append({"indice": i, "error": "tipo u hotel_id inválido."})
            continue
        day = date.today()
        if e.get("fecha"):
            try:
                day = date.fromisoformat(str(e["fecha"])[:10])
            except ValueError:
                pass
        if day > date.today() or day < date.today() - timedelta(days=7):
            day = date.today()
        imp = read_impression(e.get("impresion"))
        sponsored = bool(imp and imp.get("h") == h.slug and imp.get("s"))
        city = e.get("ciudad") or (imp or {}).get("c") or h.city
        n = max(1, min(int(e.get("cantidad") or 1), 1000)) if str(e.get("cantidad") or "1").isdigit() else 1
        if (e.get("impresion") or e.get("ref")) and not claim_once(e.get("impresion"), kind, e.get("ref"), h.slug, origin, day=day):
            dup += 1
            continue
        record(h, kind, origin, city, sponsored, n=n, day=day)
        ok += 1
    return ok, dup, errors


def stats(hotel, d0, d1):
    """Métricas de publicidad del hotel entre d0 y d1 (inclusive)."""
    qs = AdStat.objects.filter(hotel=hotel, date__gte=d0, date__lte=d1)
    totals = {k: 0 for k in ("impresion", "vista", "clic", "reserva")}
    for r in qs.values("kind").annotate(n=Sum("count")):
        totals[r["kind"]] = r["n"]
    sponsored = {k: 0 for k in totals}
    for r in qs.filter(sponsored=True).values("kind").annotate(n=Sum("count")):
        sponsored[r["kind"]] = r["n"]
    by_origin = {}
    for r in qs.values("origin", "kind").annotate(n=Sum("count")):
        by_origin.setdefault(r["origin"], {k: 0 for k in totals})[r["kind"]] = r["n"]
    by_city = {}
    for r in qs.exclude(city="").values("city", "kind").annotate(n=Sum("count")):
        by_city.setdefault(r["city"], {k: 0 for k in totals})[r["kind"]] = r["n"]
    days = {}
    for r in qs.values("date", "kind").annotate(n=Sum("count")):
        days.setdefault(r["date"], {k: 0 for k in totals})[r["kind"]] = r["n"]
    series, d = [], d0
    while d <= d1:
        series.append({"date": d.isoformat(), **days.get(d, {k: 0 for k in totals})})
        d += timedelta(days=1)
    pct = lambda a, b: round(a * 100 / b, 1) if b else 0
    return {
        "from": d0, "to": d1, "totals": totals, "sponsored": sponsored,
        "ctr_pct": pct(totals["clic"] + totals["vista"], totals["impresion"]),
        "conversion_pct": pct(totals["reserva"], totals["vista"] + totals["clic"]),
        "by_origin": sorted([{"origin": o, **v} for o, v in by_origin.items()], key=lambda x: -x["impresion"] - x["vista"]),
        "by_city": sorted([{"city": c, **v} for c, v in by_city.items()], key=lambda x: -x["impresion"] - x["vista"])[:10],
        "series": series,
    }
