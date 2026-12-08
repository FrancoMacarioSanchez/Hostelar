import hashlib
import secrets
from decimal import Decimal

from django.db import models

AMENITY_CATEGORIES = [("comfort", "Comodidad"), ("food", "Comida"), ("wellness", "Bienestar"),
                      ("activity", "Actividad"), ("safety", "Seguridad"), ("other", "Otro")]


class Amenity(models.Model):
    name = models.CharField(max_length=80)
    icon = models.CharField(max_length=40, default="sparkles", help_text="Nombre del ícono (ej: wifi, coffee, snowflake)")
    category = models.CharField(max_length=10, choices=AMENITY_CATEGORIES, default="comfort")
    description = models.CharField(max_length=200, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["category", "name"]
        verbose_name_plural = "amenities"

    def __str__(self):
        return self.name


class Room(models.Model):
    PRIVATE, DORM = "private", "dorm"
    name = models.CharField(max_length=80)
    code = models.CharField(max_length=20, blank=True)
    kind = models.CharField(max_length=8, choices=[(PRIVATE, "Privada"), (DORM, "Compartida (por cama)")], default=PRIVATE)
    bathroom = models.CharField(max_length=8, choices=[("private", "Baño privado"), ("shared", "Baño compartido")], default="private")
    floor = models.SmallIntegerField(default=0)
    capacity = models.PositiveSmallIntegerField(default=2)
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0, help_text="Por noche (habitación privada) o por cama (compartida)")
    description = models.TextField(blank=True)
    photo_url = models.URLField(blank=True)
    amenities = models.ManyToManyField(Amenity, blank=True, related_name="rooms")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["floor", "name"]

    def __str__(self):
        return self.name


class Bed(models.Model):
    TYPES = [("single", "Individual"), ("bunk_top", "Cucheta superior"), ("bunk_bottom", "Cucheta inferior"),
             ("double", "Doble"), ("queen", "Queen"), ("king", "King")]
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name="beds")
    label = models.CharField(max_length=30)
    bed_type = models.CharField(max_length=12, choices=TYPES, default="single")
    price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True, help_text="Vacío = precio de la habitación")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["room_id", "label"]

    def __str__(self):
        return f"{self.room} / {self.label}"

    @property
    def effective_price(self):
        return self.price if self.price is not None else self.room.price


class Service(models.Model):
    name = models.CharField(max_length=80)
    icon = models.CharField(max_length=40, default="concierge-bell")
    description = models.CharField(max_length=240, blank=True)
    included = models.BooleanField(default=True, help_text="Incluido en la tarifa")
    price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    is_available = models.BooleanField(default=True, help_text="Disponible hoy")
    schedule = models.CharField(max_length=80, blank=True, help_text="Ej: 07:00 a 10:00")
    capacity = models.PositiveIntegerField(null=True, blank=True, help_text="Cupos diarios (vacío = ilimitado)")

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class MembershipPlan(models.Model):
    name = models.CharField(max_length=80)
    description = models.CharField(max_length=240, blank=True)
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    period = models.CharField(max_length=8, choices=[("monthly", "Mensual"), ("annual", "Anual")], default="monthly")
    discount_pct = models.PositiveSmallIntegerField(default=0)
    perks = models.JSONField(default=list, blank=True)
    services = models.ManyToManyField(Service, blank=True)
    color = models.CharField(max_length=7, default="#6366f1")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["price"]

    def __str__(self):
        return self.name


class Member(models.Model):
    plan = models.ForeignKey(MembershipPlan, on_delete=models.PROTECT, related_name="members")
    name = models.CharField(max_length=120)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    start = models.DateField()
    end = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=8, choices=[("active", "Activa"), ("paused", "Pausada"), ("expired", "Vencida")], default="active")

    class Meta:
        ordering = ["-start"]


class Booking(models.Model):
    STATUS = [("pending", "Pendiente"), ("confirmed", "Confirmada"), ("checked_in", "Check-in"),
              ("checked_out", "Check-out"), ("cancelled", "Cancelada")]
    ACTIVE = ["pending", "confirmed", "checked_in"]
    room = models.ForeignKey(Room, on_delete=models.PROTECT, related_name="bookings")
    bed = models.ForeignKey(Bed, null=True, blank=True, on_delete=models.PROTECT, related_name="bookings")
    guest_name = models.CharField(max_length=120)
    guest_email = models.EmailField(blank=True)
    guest_phone = models.CharField(max_length=40, blank=True)
    guests = models.PositiveSmallIntegerField(default=1)
    check_in = models.DateField()
    check_out = models.DateField()
    status = models.CharField(max_length=12, choices=STATUS, default="confirmed")
    source = models.CharField(max_length=10, default="manual")
    member = models.ForeignKey(Member, null=True, blank=True, on_delete=models.SET_NULL)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-check_in", "-id"]

    @property
    def nights(self):
        return max((self.check_out - self.check_in).days, 1)

    def compute_total(self):
        unit = self.bed.effective_price if self.bed_id else self.room.price
        total = Decimal(unit) * self.nights
        if self.member_id and self.member.status == "active":
            total = total * (100 - self.member.plan.discount_pct) / 100
        return total.quantize(Decimal("0.01"))


class ApiKey(models.Model):
    name = models.CharField(max_length=80)
    prefix = models.CharField(max_length=12, editable=False)
    key_hash = models.CharField(max_length=64, unique=True, editable=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(null=True, blank=True)

    @staticmethod
    def hash(raw):
        return hashlib.sha256(raw.encode()).hexdigest()

    @classmethod
    def generate(cls, name):
        raw = "hst_" + secrets.token_urlsafe(32)
        obj = cls.objects.create(name=name, prefix=raw[:10], key_hash=cls.hash(raw))
        return obj, raw
