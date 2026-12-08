from rest_framework import serializers

from .models import Amenity, ApiKey, Bed, Booking, Member, MembershipPlan, Room, Service


class AmenitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Amenity
        fields = "__all__"


class BedSerializer(serializers.ModelSerializer):
    class Meta:
        model = Bed
        fields = ["id", "room", "label", "bed_type", "price", "is_active"]


class RoomSerializer(serializers.ModelSerializer):
    beds = BedSerializer(many=True, read_only=True)
    amenity_ids = serializers.PrimaryKeyRelatedField(source="amenities", many=True, queryset=Amenity.objects.all(), required=False)

    class Meta:
        model = Room
        fields = ["id", "name", "code", "kind", "bathroom", "floor", "capacity", "price", "description", "photo_url",
                  "is_active", "beds", "amenity_ids"]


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

    class Meta:
        model = Booking
        fields = "__all__"

    def validate(self, attrs):
        inst = self.instance
        g = lambda k: attrs.get(k, getattr(inst, k, None) if inst else (Booking._meta.get_field(k).default if k == "status" else None))
        ci, co, room, bed = g("check_in"), g("check_out"), g("room"), g("bed")
        if co <= ci:
            raise serializers.ValidationError("El check-out debe ser posterior al check-in.")
        if room.kind == Room.DORM and not bed:
            raise serializers.ValidationError("Las habitaciones compartidas se reservan por cama.")
        if bed and bed.room_id != room.id:
            raise serializers.ValidationError("La cama no pertenece a esa habitación.")
        if g("status") in Booking.ACTIVE:
            qs = Booking.objects.filter(status__in=Booking.ACTIVE, check_in__lt=co, check_out__gt=ci)
            if inst:
                qs = qs.exclude(pk=inst.pk)
            clash = qs.filter(bed=bed) if bed else qs.filter(room=room)
            if clash.exists():
                raise serializers.ValidationError("Ya hay una reserva que se superpone en esas fechas.")
        return attrs

    def _save(self, instance):
        instance.total = instance.compute_total()
        instance.save(update_fields=["total"])
        return instance

    def create(self, vd):
        return self._save(super().create(vd))

    def update(self, inst, vd):
        return self._save(super().update(inst, vd))


class ApiKeySerializer(serializers.ModelSerializer):
    class Meta:
        model = ApiKey
        fields = ["id", "name", "prefix", "is_active", "created_at", "last_used_at"]
        read_only_fields = ["prefix", "created_at", "last_used_at"]
