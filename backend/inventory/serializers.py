from django.db import transaction
from rest_framework import serializers

from . import services
from .models import (Amenity, ApiKey, Bed, Block, Booking, CalendarFeed, CheckinRequest, Guest, Member, MembershipPlan, RateRule, Review,
                     Room, Service, ServiceRequest, Task)


class AmenitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Amenity
        fields = "__all__"


class BedSerializer(serializers.ModelSerializer):
    class Meta:
        model = Bed
        fields = ["id", "room", "label", "bed_type", "price", "is_active", "clean_status"]


class RoomSerializer(serializers.ModelSerializer):
    beds = BedSerializer(many=True, read_only=True)
    amenity_ids = serializers.PrimaryKeyRelatedField(source="amenities", many=True, queryset=Amenity.objects.all(), required=False)

    class Meta:
        model = Room
        fields = ["id", "name", "code", "kind", "bathroom", "floor", "capacity", "price", "description", "photo_url",
                  "photos", "is_active", "clean_status", "beds", "amenity_ids"]


class ServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = "__all__"


class MembershipPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = MembershipPlan
        fields = "__all__"


class MemberSerializer(serializers.ModelSerializer):
    plan_name = serializers.CharField(source="plan.name", read_only=True)

    class Meta:
        model = Member
        fields = "__all__"


class BookingSerializer(serializers.ModelSerializer):
    room_name = serializers.CharField(source="room.name", read_only=True)
    bed_label = serializers.CharField(source="bed.label", read_only=True, default=None)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    guest_name = serializers.CharField(max_length=120, required=False, allow_blank=True)

    class Meta:
        model = Booking
        fields = "__all__"
        read_only_fields = ["deposit", "hold_until", "cancel_reason"]

    def validate(self, attrs):
        inst = self.instance
        g = lambda k: attrs.get(k, getattr(inst, k, None) if inst else (Booking._meta.get_field(k).default if k == "status" else None))
        ci, co, room, bed = g("check_in"), g("check_out"), g("room"), g("bed")
        if not (g("guest_name") or g("guest")):
            raise serializers.ValidationError("Indicá el nombre del huésped o elegí uno guardado.")
        if co <= ci:
            raise serializers.ValidationError("El check-out debe ser posterior al check-in.")
        if room.kind == Room.DORM and not bed:
            raise serializers.ValidationError("Las habitaciones compartidas se reservan por cama.")
        if bed and bed.room_id != room.id:
            raise serializers.ValidationError("La cama no pertenece a esa habitación.")
        return attrs

    PRICED = ("room_id", "bed_id", "check_in", "check_out", "member_id", "manual_total")

    def _save(self, instance, before=None):
        if instance.guest_id and not instance.guest_name:
            instance.guest_name = instance.guest.full_name
            instance.guest_email = instance.guest_email or instance.guest.email
            instance.guest_phone = instance.guest_phone or instance.guest.phone
        # Cambiar la tarifa no toca lo ya reservado: solo se recotiza si cambian fechas, unidad, socio o precio acordado
        if before is None or any(before[k] != getattr(instance, k) for k in self.PRICED):
            total = instance.compute_total()
            if instance.pk and total != instance.total:
                from .facturar import live_invoice
                k = live_invoice(instance)
                if k and k.status in ("authorized", "pending", "sending"):
                    raise serializers.ValidationError("Esta estadía ya está facturada y el cambio modifica el precio. Hacé primero la nota de crédito.")
            instance.total = total
        instance.save()
        return instance

    def _ensure(self, data, inst=None):
        g = lambda k: data.get(k, getattr(inst, k, None))
        if (data.get("status") or getattr(inst, "status", "confirmed")) in Booking.ACTIVE:
            try:
                services.ensure_free(g("room"), g("bed"), g("check_in"), g("check_out"), exclude=inst.pk if inst else None)
            except services.Clash as e:
                raise serializers.ValidationError(str(e))

    @transaction.atomic
    def create(self, vd):
        self._ensure(vd)
        b = self._save(super().create(vd))
        if b.status == "confirmed":
            services.on_status_change(b, "pending")
        return b

    @transaction.atomic
    def update(self, inst, vd):
        before = {k: getattr(inst, k) for k in (*self.PRICED, "status")}
        # Cambiar notas o el teléfono de una reserva vieja no tiene por qué revisar fechas
        if any(k in vd for k in ("room", "bed", "check_in", "check_out", "status")):
            self._ensure(vd, inst)
        b = self._save(super().update(inst, vd), before)
        services.on_status_change(b, before["status"])
        return b


class ApiKeySerializer(serializers.ModelSerializer):
    class Meta:
        model = ApiKey
        fields = ["id", "name", "prefix", "is_active", "created_at", "last_used_at"]
        read_only_fields = ["prefix", "created_at", "last_used_at"]


class GuestSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    stays = serializers.IntegerField(source="bookings.count", read_only=True)

    class Meta:
        model = Guest
        fields = "__all__"


class CheckinRequestSerializer(serializers.ModelSerializer):
    booking_label = serializers.SerializerMethodField()

    class Meta:
        model = CheckinRequest
        fields = ["id", "token", "booking", "booking_label", "guest", "status", "data", "label", "expires_at", "submitted_at", "created_at"]
        read_only_fields = ["token", "guest", "status", "data", "submitted_at", "expires_at"]

    def get_booking_label(self, o):
        return f"{o.booking.guest_name} · {o.booking.room.name} · {o.booking.check_in}" if o.booking_id else None


class RateRuleSerializer(serializers.ModelSerializer):
    room_name = serializers.CharField(source="room.name", read_only=True, default=None)

    class Meta:
        model = RateRule
        fields = "__all__"

    def validate_weekdays(self, v):
        if not isinstance(v, list) or any(d not in range(7) for d in v):
            raise serializers.ValidationError("Días inválidos.")
        return sorted(set(v))

    def validate(self, a):
        g = lambda k: a.get(k, getattr(self.instance, k, None))
        if g("start") and g("end") and g("end") < g("start"):
            raise serializers.ValidationError("La fecha de fin es anterior a la de inicio.")
        if g("price") is None and g("adjust_pct") is None and not g("min_nights"):
            raise serializers.ValidationError("Poné un precio, un ajuste o una estadía mínima.")
        if g("price") is not None and g("price") < 0 or (g("adjust_pct") or 0) < -90:
            raise serializers.ValidationError("El precio no puede quedar en cero o menos.")
        return a


class UnitMixin:
    """Valida que la cama sea de la habitación (y la pide si es compartida y hace falta)."""
    bed_required = False

    def check_unit(self, a):
        g = lambda k: a.get(k, getattr(self.instance, k, None))
        room, bed = g("room"), g("bed")
        if bed and room and bed.room_id != room.pk:
            raise serializers.ValidationError("La cama no pertenece a esa habitación.")
        if self.bed_required and room and room.kind == Room.DORM and not bed:
            raise serializers.ValidationError("En una habitación compartida elegí la cama.")


class CalendarFeedSerializer(UnitMixin, serializers.ModelSerializer):
    bed_required = True
    room_name = serializers.CharField(source="room.name", read_only=True)
    bed_label = serializers.CharField(source="bed.label", read_only=True, default=None)
    export_url = serializers.SerializerMethodField()
    nights = serializers.SerializerMethodField()

    class Meta:
        model = CalendarFeed
        fields = ["id", "name", "room", "room_name", "bed", "bed_label", "url", "is_active", "last_sync", "last_error", "export_url", "nights"]
        read_only_fields = ["last_sync", "last_error"]

    def get_export_url(self, o):
        from django.conf import settings
        base = settings.HOSTELAR_PUBLIC_URL.rstrip("/")
        return f"{base}/api/directory/{self.context['request'].tenant.slug}/ical/{o.token}.ics"

    def get_nights(self, o):
        return o.blocks.count()

    def validate_url(self, v):
        from . import ical
        if v:
            try:
                ical.check_url(v)
            except ical.FeedError as e:
                raise serializers.ValidationError(str(e))
        return v

    def validate(self, a):
        self.check_unit(a)
        return a


class BlockSerializer(UnitMixin, serializers.ModelSerializer):
    class Meta:
        model = Block
        fields = ["id", "room", "bed", "start", "end", "source", "reason", "conflict"]
        read_only_fields = ["conflict"]

    def validate_source(self, v):
        if v == "ical":
            raise serializers.ValidationError("Los de otros canales entran solos.")
        return v

    def validate(self, a):
        self.check_unit(a)
        g = lambda k: a.get(k, getattr(self.instance, k, None))
        if g("end") <= g("start"):
            raise serializers.ValidationError("La fecha de fin tiene que ser posterior.")
        if services.booked(g("room"), g("bed"), g("start"), g("end")):
            raise serializers.ValidationError("Hay una reserva en esas fechas. Movela antes de bloquear.")
        return a


class TaskSerializer(UnitMixin, serializers.ModelSerializer):
    room_name = serializers.CharField(source="room.name", read_only=True, default=None)
    bed_label = serializers.CharField(source="bed.label", read_only=True, default=None)
    blocked_until = serializers.DateField(source="block.end", read_only=True, default=None)

    class Meta:
        model = Task
        fields = ["id", "kind", "room", "room_name", "bed", "bed_label", "title", "notes", "status", "due", "assignee_id", "assignee_name",
                  "blocked_until", "created_at", "done_at", "done_by"]
        read_only_fields = ["assignee_name", "created_at", "done_at", "done_by"]

    def validate(self, a):
        self.check_unit(a)
        g = lambda k: a.get(k, getattr(self.instance, k, None))
        if not g("title") and not g("room"):
            raise serializers.ValidationError("Contá qué hay que hacer o elegí la habitación.")
        return a


class ServiceRequestSerializer(serializers.ModelSerializer):
    guest_name = serializers.CharField(source="booking.guest_name", read_only=True)
    unit = serializers.CharField(source="booking.unit_name", read_only=True)

    class Meta:
        model = ServiceRequest
        fields = ["id", "booking", "guest_name", "unit", "service", "name", "quantity", "note", "status", "reply", "created_at"]


class ReviewSerializer(serializers.ModelSerializer):
    unit = serializers.CharField(source="booking.unit_name", read_only=True)

    class Meta:
        model = Review
        fields = ["id", "rating", "text", "author", "unit", "reply", "replied_at", "created_at"]
