import os
import uuid
from datetime import date, timedelta

from django.conf import settings
from django.db.models import ProtectedError
from django.utils import timezone

from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, parser_classes, authentication_classes, permission_classes, throttle_classes
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from . import services
from .auth import ApiKeyAuthentication, HasApiKey, IsHotelStaff
from .models import Amenity, ApiKey, Bed, Booking, CheckinRequest, Guest, Member, MembershipPlan, Room, Service
from .serializers import (AmenitySerializer, ApiKeySerializer, BedSerializer, BookingSerializer, CheckinRequestSerializer,
                          GuestSerializer, MemberSerializer,
                          MembershipPlanSerializer, RoomSerializer, ServiceSerializer)


def parse_range(request):
    try:
        ci = date.fromisoformat(request.query_params["check_in"])
        co = date.fromisoformat(request.query_params["check_out"])
        guests = int(request.query_params.get("guests", 1))
    except (KeyError, ValueError):
        return None, Response({"detail": "Parámetros requeridos: check_in, check_out (YYYY-MM-DD); opcional guests."}, status=400)
    if co <= ci or (co - ci).days > 365:
        return None, Response({"detail": "check_out debe ser posterior a check_in (hasta 365 noches)."}, status=400)
    return (ci, co, guests), None


class StaffModelViewSet(viewsets.ModelViewSet):
    permission_classes = [IsHotelStaff]


class AmenityViewSet(StaffModelViewSet):
    queryset = Amenity.objects.all()
    serializer_class = AmenitySerializer


class RoomViewSet(StaffModelViewSet):
    queryset = Room.objects.prefetch_related("beds", "amenities")
    serializer_class = RoomSerializer


class BedViewSet(StaffModelViewSet):
    queryset = Bed.objects.all()
    serializer_class = BedSerializer


class ServiceViewSet(StaffModelViewSet):
    queryset = Service.objects.all()
    serializer_class = ServiceSerializer


class MembershipPlanViewSet(StaffModelViewSet):
    queryset = MembershipPlan.objects.all()
    serializer_class = MembershipPlanSerializer


class MemberViewSet(StaffModelViewSet):
    queryset = Member.objects.select_related("plan")
    serializer_class = MemberSerializer


class BookingViewSet(StaffModelViewSet):
    queryset = Booking.objects.select_related("room", "bed")
    serializer_class = BookingSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("from"):
            qs = qs.filter(check_out__gte=p["from"])
        return qs

    @action(detail=False, url_path="availability")
    def availability(self, request):
        r, err = parse_range(request)
        return err or Response(services.availability(*r))


    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({"detail": "Tiene pagos o facturas: no se borra, cancelala."}, status=409)


class ApiKeyViewSet(StaffModelViewSet):
    queryset = ApiKey.objects.all()
    serializer_class = ApiKeySerializer
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def create(self, request, *args, **kwargs):
        obj, raw = ApiKey.generate(request.data.get("name") or "Clave")
        return Response({**ApiKeySerializer(obj).data, "key": raw}, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([IsHotelStaff])
def dashboard(request):
    return Response(services.dashboard())


# ---- API pública con API key (para quienes publican/publicitan el hotel) ----
class PublicBase(APIView):
    authentication_classes = [ApiKeyAuthentication]
    permission_classes = [HasApiKey]


class PublicHotelView(PublicBase):
    def get(self, request):
        from tenants.views import hotel_public
        return Response({**hotel_public(request.tenant), **services.snapshot(request.tenant.modules)})


class PublicAvailabilityView(PublicBase):
    def get(self, request):
        r, err = parse_range(request)
        return err or Response(services.availability(*r, enforce_min=True))


class GuestViewSet(StaffModelViewSet):
    queryset = Guest.objects.all()
    serializer_class = GuestSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        q = self.request.query_params.get("q")
        if q:
            from django.db.models import Q
            qs = qs.filter(Q(first_name__icontains=q) | Q(last_name__icontains=q) | Q(doc_number__icontains=q) | Q(email__icontains=q))
        return qs

    @action(detail=True)
    def stays(self, request, pk=None):
        return Response(list(Booking.objects.filter(guest_id=pk).values("id", "room__name", "check_in", "check_out", "status", "total")))


class CheckinRequestViewSet(StaffModelViewSet):
    queryset = CheckinRequest.objects.select_related("booking", "booking__room")
    serializer_class = CheckinRequestSerializer
    http_method_names = ["get", "post", "delete", "head", "options"]

    def perform_create(self, serializer):
        serializer.save(token=CheckinRequest.new_token(), expires_at=timezone.now() + timedelta(days=3))

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        ci = self.get_object()
        if ci.status != "submitted":
            return Response({"detail": "La ficha todavía no fue completada."}, status=400)
        services.approve_checkin(ci)
        return Response(CheckinRequestSerializer(ci).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        ci = self.get_object()
        ci.status = "rejected"
        ci.save()
        return Response(CheckinRequestSerializer(ci).data)


@api_view(["GET"])
@permission_classes([IsHotelStaff])
def metrics(request):
    try:
        d1 = date.fromisoformat(request.query_params.get("to") or "") 
    except ValueError:
        d1 = date.today() + timedelta(days=1)
    try:
        d0 = date.fromisoformat(request.query_params.get("from") or "")
    except ValueError:
        d0 = d1 - timedelta(days=30)
    if d1 <= d0:
        return Response({"detail": "Rango inválido."}, status=400)
    return Response(services.metrics(d0, d1))


MAGIC = {b"\xff\xd8\xff": "jpg", b"\x89PNG": "png", b"GIF8": "gif"}


@api_view(["POST"])
@permission_classes([IsHotelStaff])
@parser_classes([MultiPartParser])
def upload(request):
    """Sube una imagen (jpg/png/webp/gif, máx 5 MB) a la carpeta del hotel y devuelve su URL."""
    f = request.FILES.get("file")
    if not f:
        return Response({"detail": "Falta el archivo."}, status=400)
    if f.size > 5 * 1024 * 1024:
        return Response({"detail": "La imagen supera 5 MB."}, status=400)
    head = f.read(12)
    f.seek(0)
    ext = next((e for m, e in MAGIC.items() if head.startswith(m)), None) or ("webp" if head[:4] == b"RIFF" and head[8:12] == b"WEBP" else None)
    if not ext:
        return Response({"detail": "Formato no permitido (jpg, png, webp o gif)."}, status=400)
    folder = os.path.join(settings.MEDIA_ROOT, request.tenant.schema_name)
    os.makedirs(folder, exist_ok=True)
    name = f"{uuid.uuid4().hex}.{ext}"
    with open(os.path.join(folder, name), "wb") as out:
        for chunk in f.chunks():
            out.write(chunk)
    return Response({"url": f"{settings.MEDIA_URL}{request.tenant.schema_name}/{name}"}, status=201)
