from datetime import date

from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from . import services
from .auth import ApiKeyAuthentication, HasApiKey, IsHotelStaff
from .models import Amenity, ApiKey, Bed, Booking, Member, MembershipPlan, Room, Service
from .serializers import (AmenitySerializer, ApiKeySerializer, BedSerializer, BookingSerializer, MemberSerializer,
                          MembershipPlanSerializer, RoomSerializer, ServiceSerializer)


def parse_range(request):
    try:
        ci = date.fromisoformat(request.query_params["check_in"])
        co = date.fromisoformat(request.query_params["check_out"])
        guests = int(request.query_params.get("guests", 1))
    except (KeyError, ValueError):
        return None, Response({"detail": "Parámetros requeridos: check_in, check_out (YYYY-MM-DD); opcional guests."}, status=400)
    if co <= ci:
        return None, Response({"detail": "check_out debe ser posterior a check_in."}, status=400)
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
        return err or Response(services.availability(*r))
