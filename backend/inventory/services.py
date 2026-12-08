from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Count, Q, Sum

from .models import Amenity, Bed, Booking, Guest, MembershipPlan, Room, Service


def overlapping(check_in, check_out):
    return Q(status__in=Booking.ACTIVE, check_in__lt=check_out, check_out__gt=check_in)


def availability(check_in, check_out, guests=1):
    """Habitaciones privadas libres y camas libres de compartidas para el rango dado."""
    busy = Booking.objects.filter(overlapping(check_in, check_out))
    busy_rooms = set(busy.filter(bed__isnull=True).values_list("room_id", flat=True))
    busy_beds = set(busy.filter(bed__isnull=False).values_list("bed_id", flat=True))
    nights = max((check_out - check_in).days, 1)
    out = []
    for room in Room.objects.filter(is_active=True).prefetch_related("amenities", "beds"):
        base = {"id": room.id, "name": room.name, "kind": room.kind, "capacity": room.capacity, "bathroom": room.bathroom,
                "photo_url": room.photo_url, "amenities": [a.name for a in room.amenities.all() if a.is_active]}
        if room.kind == Room.PRIVATE:
            if room.id in busy_rooms or room.capacity < guests:
                continue
            out.append({**base, "price_per_night": str(room.price), "total": str(room.price * nights)})
        else:
            beds = [b for b in room.beds.all() if b.is_active and b.id not in busy_beds and room.id not in busy_rooms]
            if len(beds) < guests:
                continue
            out.append({**base, "available_beds": [
                {"id": b.id, "label": b.label, "type": b.bed_type, "price_per_night": str(b.effective_price),
                 "total": str(b.effective_price * nights)} for b in beds]})
    return {"check_in": check_in, "check_out": check_out, "nights": nights, "results": out}


def room_dict(r):
    d = {"id": r.id, "name": r.name, "kind": r.kind, "bathroom": r.bathroom, "floor": r.floor, "capacity": r.capacity,
         "price": str(r.price), "description": r.description, "photo_url": r.photo_url, "photos": r.photos,
         "amenities": [{"name": a.name, "icon": a.icon, "category": a.category} for a in r.amenities.all() if a.is_active]}
    if r.kind == Room.DORM:
        d["beds"] = [{"id": b.id, "label": b.label, "type": b.bed_type, "price": str(b.effective_price)}
                     for b in r.beds.all() if b.is_active]
    return d


def snapshot(modules=None):
    """Vista pública de todo lo que ofrece el hotel (la consumen la API y el sitio público)."""
    modules = modules or {}
    data = {"amenities": [{"name": a.name, "icon": a.icon, "category": a.category, "description": a.description}
                          for a in Amenity.objects.filter(is_active=True)]}
    if modules.get("rooms", True):
        data["rooms"] = [room_dict(r) for r in Room.objects.filter(is_active=True).prefetch_related("amenities", "beds")]
    if modules.get("services", True):
        data["services"] = [{"name": s.name, "icon": s.icon, "description": s.description, "included": s.included,
                             "price": str(s.price) if s.price is not None else None, "available_today": s.is_available,
                             "schedule": s.schedule} for s in Service.objects.all()]
    if modules.get("memberships", True):
        data["memberships"] = [{"name": p.name, "description": p.description, "price": str(p.price), "period": p.period,
                                "discount_pct": p.discount_pct, "perks": p.perks, "color": p.color,
                                "services": [s.name for s in p.services.all()]}
                               for p in MembershipPlan.objects.filter(is_active=True).prefetch_related("services")]
    return data


def dashboard():
    today = date.today()
    rooms = Room.objects.filter(is_active=True)
    private_rooms = rooms.filter(kind=Room.PRIVATE).count()
    beds = Bed.objects.filter(is_active=True, room__is_active=True, room__kind=Room.DORM).count()
    units = private_rooms + beds
    active = Booking.objects.filter(overlapping(today, today + timedelta(days=1)))
    occupied = active.count()
    month_start = today.replace(day=1)
    revenue = Booking.objects.filter(check_in__gte=month_start).exclude(status="cancelled").aggregate(t=Sum("total"))["t"] or Decimal(0)
    series = []
    for i in range(14):
        d = today + timedelta(days=i)
        n = Booking.objects.filter(overlapping(d, d + timedelta(days=1))).count()
        series.append({"date": d, "occupied": n, "units": units})
    by_status = dict(Booking.objects.values_list("status").annotate(n=Count("id")))
    from .models import CheckinRequest
    in_house = list(Booking.objects.filter(status="checked_in").values("id", "guest_name", "room__name", "check_out")[:8])
    return {"in_house": in_house, "pending_checkins": CheckinRequest.objects.filter(status="submitted").count(),
            "guests_total": Guest.objects.count(), "rooms": rooms.count(), "units": units, "beds": beds, "occupied_today": occupied,
            "occupancy_pct": round(100 * occupied / units) if units else 0,
            "arrivals_today": Booking.objects.filter(check_in=today).exclude(status="cancelled").count(),
            "departures_today": Booking.objects.filter(check_out=today).exclude(status="cancelled").count(),
            "revenue_month": str(revenue), "bookings_by_status": by_status, "forecast": series,
            "upcoming": list(Booking.objects.filter(check_in__gte=today).exclude(status="cancelled").order_by("check_in")[:6]
                             .values("id", "guest_name", "check_in", "check_out", "room__name", "status"))}


def metrics(d0, d1):
    """KPIs del período [d0, d1): ocupación, ADR, RevPAR, ingresos, estadía media, cancelaciones, etc."""
    from collections import defaultdict

    days = max(min((d1 - d0).days, 366), 1)
    d1 = d0 + timedelta(days=days)
    units = Room.objects.filter(is_active=True, kind=Room.PRIVATE).count() + \
        Bed.objects.filter(is_active=True, room__is_active=True, room__kind=Room.DORM).count()
    live = Booking.objects.filter(check_in__lt=d1, check_out__gt=d0).exclude(status="cancelled").select_related("room", "guest")
    occ, rev = defaultdict(int), defaultdict(Decimal)
    by_room, by_source = defaultdict(lambda: {"nights": 0, "revenue": Decimal(0)}), defaultdict(lambda: {"bookings": 0, "revenue": Decimal(0)})
    nights_total, revenue_total = 0, Decimal(0)
    for b in live:
        rate = b.total / b.nights
        start, end = max(b.check_in, d0), min(b.check_out, d1)
        for i in range((end - start).days):
            day = start + timedelta(days=i)
            occ[day] += 1
            rev[day] += rate
        n = (end - start).days
        nights_total += n
        revenue_total += rate * n
        by_room[b.room.name]["nights"] += n
        by_room[b.room.name]["revenue"] += rate * n
    arrivals = Booking.objects.filter(check_in__gte=d0, check_in__lt=d1).select_related("guest", "member")
    valid = [b for b in arrivals if b.status != "cancelled"]
    cancelled = arrivals.filter(status="cancelled").count()
    for b in valid:
        by_source[b.source]["bookings"] += 1
        by_source[b.source]["revenue"] += b.total
    capacity = units * days
    avg_stay = round(sum(b.nights for b in valid) / len(valid), 1) if valid else 0
    lead = [max((b.check_in - b.created_at.date()).days, 0) for b in valid]
    nat = defaultdict(int)
    guest_ids = {b.guest_id for b in valid if b.guest_id}
    for b in valid:
        if b.guest_id and b.guest.nationality:
            nat[b.guest.nationality] += 1
    returning = sum(1 for g in guest_ids if Booking.objects.filter(guest_id=g).exclude(status="cancelled").count() > 1)
    series = [{"date": d0 + timedelta(days=i), "occupied": occ[d0 + timedelta(days=i)],
               "revenue": float(rev[d0 + timedelta(days=i)])} for i in range(days)]
    return {
        "from": d0, "to": d1, "days": days, "units": units,
        "occupancy_pct": round(100 * nights_total / capacity, 1) if capacity else 0,
        "revenue": float(revenue_total),
        "adr": round(float(revenue_total) / nights_total, 2) if nights_total else 0,
        "revpar": round(float(revenue_total) / capacity, 2) if capacity else 0,
        "occupied_nights": nights_total, "bookings": len(valid), "avg_stay": avg_stay,
        "avg_lead_days": round(sum(lead) / len(lead), 1) if lead else 0,
        "cancellation_pct": round(100 * cancelled / (len(valid) + cancelled), 1) if (valid or cancelled) else 0,
        "members_pct": round(100 * sum(1 for b in valid if b.member_id) / len(valid), 1) if valid else 0,
        "guests": len(guest_ids), "returning_guests": returning,
        "new_guests": Guest.objects.filter(created_at__date__gte=d0, created_at__date__lt=d1).count(),
        "by_room": sorted(({"name": k, "nights": v["nights"], "revenue": float(v["revenue"])} for k, v in by_room.items()), key=lambda x: -x["revenue"]),
        "by_source": [{"source": k, "bookings": v["bookings"], "revenue": float(v["revenue"])} for k, v in by_source.items()],
        "nationalities": sorted(({"name": k, "count": v} for k, v in nat.items()), key=lambda x: -x["count"])[:6],
        "series": series,
    }


def clean_checkin_data(raw):
    """Filtra lo que manda el huésped: solo campos permitidos, con largos acotados."""
    out = {}
    for f in Guest.PUBLIC_FIELDS:
        if f not in raw:
            continue
        v = raw[f]
        if f == "marketing_consent":
            out[f] = bool(v)
        elif f == "birth_date":
            try:
                out[f] = date.fromisoformat(str(v)).isoformat() if v else ""
            except ValueError:
                raise ValueError("Fecha de nacimiento inválida.")
        else:
            out[f] = str(v)[:200].strip()
    if not out.get("first_name"):
        raise ValueError("El nombre es obligatorio.")
    comps = []
    for c in (raw.get("companions") or [])[:10]:
        if isinstance(c, dict) and str(c.get("name", "")).strip():
            comps.append({k: str(c.get(k, ""))[:80].strip() for k in ("name", "doc_number", "nationality")})
    out["companions"] = comps
    return out


def approve_checkin(ci):
    """Crea o actualiza el huésped con los datos de la ficha y lo asocia a la reserva."""
    data = dict(ci.data)
    comps = data.pop("companions", [])
    if not data.get("birth_date"):
        data.pop("birth_date", None)
    guest = None
    if data.get("doc_number"):
        guest = Guest.objects.filter(doc_number=data["doc_number"]).first()
    if guest:
        for k, v in data.items():
            if v not in ("", None):
                setattr(guest, k, v)
        guest.save()
    else:
        guest = Guest.objects.create(**data)
    ci.guest, ci.status = guest, "approved"
    ci.save()
    if ci.booking_id:
        b = ci.booking
        b.guest, b.companions = guest, comps
        b.guest_name = guest.full_name
        b.guest_email = guest.email or b.guest_email
        b.guest_phone = guest.phone or b.guest_phone
        b.save()
    return guest
