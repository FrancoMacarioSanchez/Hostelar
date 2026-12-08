from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Count, Q, Sum

from .models import Amenity, Bed, Booking, MembershipPlan, Room, Service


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
         "price": str(r.price), "description": r.description, "photo_url": r.photo_url,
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
    return {"rooms": rooms.count(), "units": units, "beds": beds, "occupied_today": occupied,
            "occupancy_pct": round(100 * occupied / units) if units else 0,
            "arrivals_today": Booking.objects.filter(check_in=today).exclude(status="cancelled").count(),
            "departures_today": Booking.objects.filter(check_out=today).exclude(status="cancelled").count(),
            "revenue_month": str(revenue), "bookings_by_status": by_status, "forecast": series,
            "upcoming": list(Booking.objects.filter(check_in__gte=today).exclude(status="cancelled").order_by("check_in")[:6]
                             .values("id", "guest_name", "check_in", "check_out", "room__name", "status"))}
