import re
from datetime import date

from django.conf import settings
from django.db import transaction
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from django_tenants.utils import schema_context

from accounts.models import User
from inventory import services
from inventory.auth import IsHotelStaff
from inventory.views import parse_range
from django.utils import timezone

from .models import Domain, Hotel, norm_city

HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


def brand_dict(h):
    return {f: getattr(h, f) for f in Hotel.BRAND_FIELDS}


def hotel_public(h):
    return {"slug": h.slug, **{f: getattr(h, f) for f in Hotel.PROFILE_FIELDS if f != "is_published"},
            "brand": brand_dict(h), "modules": h.modules}


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    return Response({"status": "ok"})


@api_view(["POST"])
@permission_classes([AllowAny])
@authentication_classes([])
def signup(request):
    d = request.data
    name, email, password = (d.get("hotel_name") or "").strip(), (d.get("email") or "").strip().lower(), d.get("password") or ""
    slug = re.sub(r"[^a-z0-9-]", "", (d.get("slug") or re.sub(r"\s+", "-", name.lower())).lower())[:40].strip("-")
    errors = {}
    if not name: errors["hotel_name"] = "Requerido."
    if "@" not in email: errors["email"] = "Email inválido."
    if len(password) < 8: errors["password"] = "Mínimo 8 caracteres."
    if len(slug) < 3 or slug in settings.RESERVED_SLUGS or slug.startswith("_"): errors["slug"] = "Identificador inválido o reservado."
    elif Hotel.objects.filter(slug=slug).exists(): errors["slug"] = "Ya está en uso."
    if User.objects.filter(username=email).exists(): errors["email"] = "Ya existe una cuenta con ese email."
    if errors:
        return Response({"errors": errors}, status=400)
    hotel = Hotel(schema_name="h_" + slug.replace("-", "_"), slug=slug, name=name, kind=d.get("kind") or "hostel",
                  city=d.get("city", ""))
    hotel.save()  # crea el esquema y migra
    Domain.objects.create(domain=f"{slug}.hostelar.local", tenant=hotel, is_primary=True)
    User.objects.create_user(username=email, email=email, password=password, hotel=hotel, role="owner",
                             first_name=(d.get("owner_name") or "")[:30])
    if d.get("demo"):
        seed_demo(hotel)
    return Response({"slug": slug}, status=201)


def seed_demo(hotel):
    from inventory.models import Amenity, Bed, MembershipPlan, Room, Service
    with schema_context(hotel.schema_name):
        am = {n: Amenity.objects.create(name=n, icon=i, category=c) for n, i, c in [
            ("WiFi veloz", "wifi", "comfort"), ("Aire acondicionado", "snowflake", "comfort"),
            ("Desayuno", "coffee", "food"), ("Lockers", "lock", "safety"), ("Cocina compartida", "chef-hat", "food"),
            ("Terraza", "sun", "activity")]}
        p = Room.objects.create(name="Suite Vista", kind="private", capacity=2, price=68000, floor=2,
                                description="Cama queen, baño privado y balcón.")
        p.amenities.set([am["WiFi veloz"], am["Aire acondicionado"], am["Desayuno"]])
        dorm = Room.objects.create(name="Dorm Mixto 6", kind="dorm", bathroom="shared", capacity=6, price=18000, floor=1)
        dorm.amenities.set([am["WiFi veloz"], am["Lockers"]])
        for i in range(1, 4):
            Bed.objects.create(room=dorm, label=f"C{i} abajo", bed_type="bunk_bottom")
            Bed.objects.create(room=dorm, label=f"C{i} arriba", bed_type="bunk_top")
        Service.objects.create(name="Desayuno buffet", icon="coffee", included=True, schedule="07:00 a 10:00")
        Service.objects.create(name="Lavandería", icon="shirt", included=False, price=6000)
        Service.objects.create(name="Tour por la ciudad", icon="map", included=False, price=25000, capacity=12)
        MembershipPlan.objects.create(name="Viajero Frecuente", description="Para quienes vuelven", price=15000,
                                      discount_pct=10, perks=["10% en estadías", "Late check-out", "Lavandería gratis 1x"], color="#10b981")


@api_view(["GET"])
@permission_classes([AllowAny])
@authentication_classes([])
def directory(request):
    qs = Hotel.objects.filter(is_published=True)
    q, city = request.query_params.get("q"), request.query_params.get("city")
    if q: qs = qs.filter(name__icontains=q)
    if city: qs = qs.filter(city_key__contains=norm_city(city))
    return Response([hotel_public(h) for h in qs.order_by("name")])


def _get(slug):
    return Hotel.objects.filter(slug=slug, is_published=True).first()


@api_view(["GET"])
@permission_classes([AllowAny])
@authentication_classes([])
def directory_detail(request, slug):
    h = _get(slug)
    if not h:
        return Response({"detail": "No encontrado."}, status=404)
    with schema_context(h.schema_name):
        return Response({**hotel_public(h), **services.snapshot(h.modules)})


@api_view(["GET"])
@permission_classes([AllowAny])
@authentication_classes([])
def directory_availability(request, slug):
    h = _get(slug)
    if not h:
        return Response({"detail": "No encontrado."}, status=404)
    r, err = parse_range(request)
    if err:
        return err
    with schema_context(h.schema_name):
        return Response(services.availability(*r))


@api_view(["GET", "PATCH"])
@permission_classes([IsHotelStaff])
def settings_view(request):
    h = Hotel.objects.get(pk=request.tenant.pk)
    if request.method == "PATCH":
        d = request.data
        for f in Hotel.PROFILE_FIELDS + Hotel.BRAND_FIELDS:
            if f in d:
                if f in ("primary_color", "accent_color") and not HEX.match(str(d[f])):
                    return Response({"detail": f"{f}: color hex inválido."}, status=400)
                setattr(h, f, d[f])
        for f in ("lat", "lon"):
            if f in d and d[f] in ("", None):
                setattr(h, f, None)
        if "gallery" in d:
            g = d["gallery"]
            h.gallery = [str(u)[:300] for u in g[:12]] if isinstance(g, list) else []
        if isinstance(d.get("modules"), dict):
            h.modules = {**h.modules, **{k: bool(v) for k, v in d["modules"].items()}}
        h.full_clean(exclude=["schema_name", "slug"])
        h.save()
    return Response({**hotel_public(h), "is_published": h.is_published})


def _ci_summary(ci, h):
    b = ci.booking
    return {"status": ci.status, "hotel": {"name": h.name, "slug": h.slug, "brand": brand_dict(h), "message": h.checkin_message},
            "booking": ({"guest_name": b.guest_name, "room": b.room.name, "check_in": b.check_in, "check_out": b.check_out} if b else None),
            "data": ci.data if ci.status == "pending" else {}}


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@authentication_classes([])
def checkin_public(request, slug, token):
    """Ficha de recepción por QR: el huésped la completa; el staff la revisa y aprueba."""
    h = _get(slug)
    if not h:
        return Response({"detail": "No encontrado."}, status=404)
    with schema_context(h.schema_name):
        from inventory.models import CheckinRequest
        ci = CheckinRequest.objects.select_related("booking", "booking__room").filter(token=token).first()
        if not ci or ci.expires_at < timezone.now():
            return Response({"detail": "Este código venció o no existe. Pedí uno nuevo en recepción."}, status=404)
        if request.method == "GET":
            return Response(_ci_summary(ci, h))
        if ci.status != "pending":
            return Response({"detail": "Esta ficha ya fue enviada."}, status=409)
        if not request.data.get("accepted_terms"):
            return Response({"detail": "Tenés que aceptar el tratamiento de datos."}, status=400)
        try:
            ci.data = services.clean_checkin_data(request.data)
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)
        ci.status, ci.submitted_at = "submitted", timezone.now()
        ci.save()
        return Response({"status": "submitted"})


SOURCES = {"rumbo": "rumbo", "viajecitos": "viajecitos"}


@api_view(["POST"])
@permission_classes([AllowAny])
@authentication_classes([])
def booking_request(request, slug):
    """Pedido de reserva desde la página pública del hotel. Queda «Pendiente» hasta que el hotel la confirme.

    Si llega desde Rumbo o Viajecitos (origen / imp), se atribuye a ese canal y suma una «reserva» en Publicidad.
    """
    from ads import services as ads
    from inventory.models import Bed, Room
    from inventory.serializers import BookingSerializer
    h = _get(slug)
    if not h or h.modules.get("bookings") is False:
        return Response({"detail": "Este hotel no recibe reservas online."}, status=404)
    d = request.data
    if d.get("website"):  # trampa anti-bots
        return Response({"status": "pending"}, status=201)
    name, email = str(d.get("guest_name") or "").strip()[:120], str(d.get("guest_email") or "").strip()[:120]
    if not name or "@" not in email:
        return Response({"detail": "Completá tu nombre y un email válido."}, status=400)
    imp = ads.read_impression(d.get("imp"))
    origin = ads.clean_origin(d.get("origen") or (imp or {}).get("o") or "hostelar")
    with schema_context(h.schema_name):
        room = Room.objects.filter(pk=d.get("room"), is_active=True).first()
        if not room:
            return Response({"detail": "Elegí una habitación."}, status=400)
        bed = None
        if room.kind == Room.DORM:
            bed = Bed.objects.filter(pk=d.get("bed"), room=room, is_active=True).first()
            if not bed:
                return Response({"detail": "Elegí una cama."}, status=400)
        s = BookingSerializer(data={
            "room": room.pk, "bed": bed.pk if bed else None, "guest_name": name, "guest_email": email,
            "guest_phone": str(d.get("guest_phone") or "")[:40], "guests": d.get("guests") or 1,
            "check_in": d.get("check_in"), "check_out": d.get("check_out"), "status": "pending",
            "source": SOURCES.get(origin, "web"), "notes": str(d.get("notes") or "")[:500]})
        if not s.is_valid():
            errs = s.errors
            msg = " ".join(str(m) for v in errs.values() for m in (v if isinstance(v, list) else [v]))
            return Response({"detail": msg or "Revisá los datos."}, status=400)
        b = s.save()
        out = {"status": "pending", "id": b.pk, "total": str(b.total), "nights": b.nights, "currency": h.currency}
    sponsored = bool(imp and imp.get("h") == h.slug and imp.get("s"))
    ads.record(h, "reserva", origin, (imp or {}).get("c") or h.city, sponsored)
    return Response(out, status=201)
