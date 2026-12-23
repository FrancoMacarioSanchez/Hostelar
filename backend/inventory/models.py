import hashlib
import secrets
from decimal import Decimal

from django.db import models
from django.db.models import Q
from django.utils import timezone

CLEAN = [("clean", "Limpia"), ("dirty", "Para limpiar"), ("cleaning", "Limpiando")]


def new_token():
    return secrets.token_urlsafe(24)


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
    photo_url = models.CharField(max_length=300, blank=True)
    photos = models.JSONField(default=list, blank=True, help_text="Galería: lista de URLs")
    amenities = models.ManyToManyField(Amenity, blank=True, related_name="rooms")
    is_active = models.BooleanField(default=True)
    clean_status = models.CharField(max_length=8, choices=CLEAN, default="clean")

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
    clean_status = models.CharField(max_length=8, choices=CLEAN, default="clean")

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


class Guest(models.Model):
    DOC = [("dni", "DNI"), ("passport", "Pasaporte"), ("other", "Otro")]
    first_name = models.CharField(max_length=80)
    last_name = models.CharField(max_length=80, blank=True)
    doc_type = models.CharField(max_length=10, choices=DOC, default="dni")
    doc_number = models.CharField(max_length=40, blank=True, db_index=True)
    nationality = models.CharField(max_length=60, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=12, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    address = models.CharField(max_length=200, blank=True)
    city = models.CharField(max_length=80, blank=True)
    country = models.CharField(max_length=80, blank=True)
    occupation = models.CharField(max_length=80, blank=True)
    trip_purpose = models.CharField(max_length=10, blank=True, choices=[("tourism", "Turismo"), ("business", "Trabajo"), ("study", "Estudio"), ("other", "Otro")])
    emergency_name = models.CharField(max_length=120, blank=True)
    emergency_phone = models.CharField(max_length=40, blank=True)
    vehicle_plate = models.CharField(max_length=20, blank=True)
    language = models.CharField(max_length=30, blank=True)
    dietary = models.CharField(max_length=200, blank=True, help_text="Alergias / dieta")
    how_found_us = models.CharField(max_length=80, blank=True)
    marketing_consent = models.BooleanField(default=False)
    is_vip = models.BooleanField(default=False)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    # Campos que el huésped puede completar solo (formulario QR). Nunca is_vip ni notes.
    PUBLIC_FIELDS = ["first_name", "last_name", "doc_type", "doc_number", "nationality", "birth_date", "gender", "email", "phone",
                     "address", "city", "country", "occupation", "trip_purpose", "emergency_name", "emergency_phone",
                     "vehicle_plate", "language", "dietary", "how_found_us", "marketing_consent"]

    class Meta:
        ordering = ["last_name", "first_name"]

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    def __str__(self):
        return self.full_name


class Booking(models.Model):
    STATUS = [("awaiting", "Esperando pago"), ("pending", "Pendiente"), ("confirmed", "Confirmada"), ("checked_in", "Check-in"),
              ("checked_out", "Check-out"), ("cancelled", "Cancelada")]
    ACTIVE = ["awaiting", "pending", "confirmed", "checked_in"]
    token = models.CharField(max_length=48, unique=True, default=new_token, editable=False)
    room = models.ForeignKey(Room, on_delete=models.PROTECT, related_name="bookings")
    bed = models.ForeignKey(Bed, null=True, blank=True, on_delete=models.PROTECT, related_name="bookings")
    guest = models.ForeignKey(Guest, null=True, blank=True, on_delete=models.SET_NULL, related_name="bookings")
    companions = models.JSONField(default=list, blank=True)
    guest_name = models.CharField(max_length=120, blank=True)
    guest_email = models.EmailField(blank=True)
    guest_phone = models.CharField(max_length=40, blank=True)
    guests = models.PositiveSmallIntegerField(default=1)
    check_in = models.DateField()
    check_out = models.DateField()
    status = models.CharField(max_length=12, choices=STATUS, default="confirmed")
    source = models.CharField(max_length=10, default="manual")
    member = models.ForeignKey(Member, null=True, blank=True, on_delete=models.SET_NULL)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    manual_total = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True, help_text="Precio acordado: pisa la tarifa")
    deposit = models.DecimalField(max_digits=12, decimal_places=2, default=0, help_text="Lo que se pide pagar online para confirmar")
    hold_until = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.CharField(max_length=200, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-check_in", "-id"]

    @property
    def nights(self):
        return max((self.check_out - self.check_in).days, 1)

    @classmethod
    def overlapping(cls, check_in, check_out):
        """Reservas que ocupan lugar en el rango. Las que esperan pago dejan de ocuparlo cuando vence el plazo."""
        return Q(status__in=cls.ACTIVE, check_in__lt=check_out, check_out__gt=check_in) & \
            ~Q(status="awaiting", hold_until__lt=timezone.now())

    @property
    def unit_name(self):
        return f"{self.room.name} · {self.bed.label}" if self.bed_id else self.room.name

    def compute_total(self):
        from .rates import quote
        if self.manual_total is not None:
            return self.manual_total
        total = Decimal(quote(self.room, self.bed, self.check_in, self.check_out)["total"])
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


class CheckinRequest(models.Model):
    """Ficha de recepción que el huésped completa desde su celular escaneando un QR."""
    STATUS = [("pending", "Pendiente"), ("submitted", "Completada"), ("approved", "Aprobada"), ("rejected", "Rechazada")]
    token = models.CharField(max_length=48, unique=True, editable=False)
    booking = models.ForeignKey(Booking, null=True, blank=True, on_delete=models.CASCADE, related_name="checkins")
    guest = models.ForeignKey(Guest, null=True, blank=True, on_delete=models.SET_NULL)
    status = models.CharField(max_length=10, choices=STATUS, default="pending")
    data = models.JSONField(default=dict, blank=True)
    label = models.CharField(max_length=80, blank=True)
    expires_at = models.DateTimeField()
    submitted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @staticmethod
    def new_token():
        return secrets.token_urlsafe(24)


# ---------------------------------------------------------------- tarifas
class RateRule(models.Model):
    """Precio por fechas: temporada, fin de semana o feriado. Gana la de mayor prioridad (y, a igualdad, la más nueva)."""
    name = models.CharField(max_length=80)
    room = models.ForeignKey(Room, null=True, blank=True, on_delete=models.CASCADE, related_name="rates", help_text="Vacío = todas")
    start = models.DateField(null=True, blank=True)
    end = models.DateField(null=True, blank=True, help_text="Incluye esta noche")
    weekdays = models.JSONField(default=list, blank=True, help_text="0 = lunes … 6 = domingo; vacío = todos")
    price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True, help_text="Precio fijo por noche")
    adjust_pct = models.SmallIntegerField(null=True, blank=True, help_text="O un ajuste sobre el precio base: 25 = +25 %")
    min_nights = models.PositiveSmallIntegerField(null=True, blank=True)
    priority = models.PositiveSmallIntegerField(default=1)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-priority", "-id"]


# ---------------------------------------------------------------- calendario y canales
class CalendarFeed(models.Model):
    """Una habitación (o cama) publicada en otro canal: se lee su iCal y se le ofrece el nuestro."""
    name = models.CharField(max_length=60)
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name="feeds")
    bed = models.ForeignKey(Bed, null=True, blank=True, on_delete=models.CASCADE, related_name="feeds")
    url = models.URLField(max_length=600, blank=True, help_text="Calendario de Booking, Airbnb, etc. (.ics)")
    token = models.CharField(max_length=48, unique=True, default=new_token, editable=False)
    is_active = models.BooleanField(default=True)
    last_sync = models.DateTimeField(null=True, blank=True)
    last_error = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["room_id", "name"]


class Block(models.Model):
    """Noches que no se venden: arreglo, uso propio o reserva que entró por otro canal."""
    SOURCES = [("manual", "Bloqueo"), ("repair", "Arreglo"), ("ical", "Otro canal")]
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name="blocks")
    bed = models.ForeignKey(Bed, null=True, blank=True, on_delete=models.CASCADE, related_name="blocks")
    start = models.DateField()
    end = models.DateField(help_text="Se libera este día")
    source = models.CharField(max_length=6, choices=SOURCES, default="manual")
    reason = models.CharField(max_length=160, blank=True)
    feed = models.ForeignKey(CalendarFeed, null=True, blank=True, on_delete=models.CASCADE, related_name="blocks")
    uid = models.CharField(max_length=250, blank=True)
    conflict = models.BooleanField(default=False, help_text="Se pisa con una reserva propia")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["start"]


# ---------------------------------------------------------------- limpieza y mantenimiento
class Task(models.Model):
    KINDS = [("clean", "Limpieza"), ("repair", "Arreglo"), ("other", "Otra tarea")]
    STATUS = [("todo", "Pendiente"), ("doing", "En curso"), ("done", "Hecha")]
    kind = models.CharField(max_length=6, choices=KINDS, default="clean")
    room = models.ForeignKey(Room, null=True, blank=True, on_delete=models.CASCADE, related_name="tasks")
    bed = models.ForeignKey(Bed, null=True, blank=True, on_delete=models.CASCADE, related_name="tasks")
    title = models.CharField(max_length=120, blank=True)
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=5, choices=STATUS, default="todo")
    due = models.DateField(default=timezone.localdate)
    # Los usuarios viven en el esquema público: se guarda id y nombre, sin clave foránea entre esquemas
    assignee_id = models.PositiveIntegerField(null=True, blank=True)
    assignee_name = models.CharField(max_length=120, blank=True)
    block = models.OneToOneField(Block, null=True, blank=True, on_delete=models.SET_NULL, related_name="task")
    created_at = models.DateTimeField(auto_now_add=True)
    done_at = models.DateTimeField(null=True, blank=True)
    done_by = models.CharField(max_length=120, blank=True)

    class Meta:
        ordering = ["due", "id"]


# ---------------------------------------------------------------- cuenta del huésped y caja
class Charge(models.Model):
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="charges")
    service = models.ForeignKey(Service, null=True, blank=True, on_delete=models.SET_NULL)
    description = models.CharField(max_length=120)
    quantity = models.PositiveSmallIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.CharField(max_length=120, blank=True)

    class Meta:
        ordering = ["created_at"]

    @property
    def total(self):
        return self.unit_price * self.quantity


class CashShift(models.Model):
    is_open = models.BooleanField(default=True)
    opened_at = models.DateTimeField(auto_now_add=True)
    opened_by = models.CharField(max_length=120)
    opening = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    closed_at = models.DateTimeField(null=True, blank=True)
    closed_by = models.CharField(max_length=120, blank=True)
    counted = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    expected = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    notes = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-opened_at"]
        constraints = [models.UniqueConstraint(fields=["is_open"], condition=Q(is_open=True), name="una_caja_abierta")]


class CashMovement(models.Model):
    """Efectivo que entra o sale sin ser de una reserva (compra, retiro, cambio)."""
    shift = models.ForeignKey(CashShift, on_delete=models.CASCADE, related_name="movements")
    amount = models.DecimalField(max_digits=12, decimal_places=2, help_text="Negativo = salida")
    concept = models.CharField(max_length=120)
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.CharField(max_length=120, blank=True)


class Payment(models.Model):
    METHODS = [("cash", "Efectivo"), ("transfer", "Transferencia"), ("card", "Tarjeta"), ("mercadopago", "Mercado Pago"), ("other", "Otro")]
    STATUS = [("ok", "Cobrado"), ("to_refund", "Para devolver"), ("refunded", "Devuelto"), ("void", "Anulado")]
    booking = models.ForeignKey(Booking, on_delete=models.PROTECT, related_name="payments")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    method = models.CharField(max_length=12, choices=METHODS, default="cash")
    status = models.CharField(max_length=10, choices=STATUS, default="ok")
    mp_id = models.CharField(max_length=40, null=True, blank=True, unique=True)
    shift = models.ForeignKey(CashShift, null=True, blank=True, on_delete=models.SET_NULL, related_name="payments")
    note = models.CharField(max_length=160, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.CharField(max_length=120, blank=True)

    class Meta:
        ordering = ["created_at"]


class ServiceRequest(models.Model):
    """Lo que el huésped pide desde su portal. Al aceptarlo, si tiene precio, va a la cuenta."""
    STATUS = [("new", "Nuevo"), ("accepted", "Aceptado"), ("rejected", "Rechazado")]
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="requests")
    service = models.ForeignKey(Service, null=True, blank=True, on_delete=models.SET_NULL)
    name = models.CharField(max_length=80)
    quantity = models.PositiveSmallIntegerField(default=1)
    note = models.CharField(max_length=300, blank=True)
    status = models.CharField(max_length=8, choices=STATUS, default="new")
    reply = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class Review(models.Model):
    booking = models.OneToOneField(Booking, on_delete=models.CASCADE, related_name="review")
    rating = models.PositiveSmallIntegerField()
    text = models.TextField(blank=True, max_length=1500)
    author = models.CharField(max_length=80)
    reply = models.TextField(blank=True, max_length=1000)
    replied_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


# ---------------------------------------------------------------- facturación (FacturAR)
class InvoiceLink(models.Model):
    """Empresa de FacturAR vinculada. Una por hotel."""
    base_url = models.CharField(max_length=300)
    token_enc = models.TextField()
    company = models.CharField(max_length=160, blank=True)
    cuit = models.CharField(max_length=11, blank=True)
    points = models.JSONField(default=list, blank=True)
    point = models.PositiveIntegerField(null=True, blank=True)
    vat = models.CharField(max_length=6, default="21")
    ready = models.BooleanField(default=False)
    missing = models.JSONField(default=list, blank=True)
    last_error = models.CharField(max_length=300, blank=True)


class Invoice(models.Model):
    STATUS = [("sending", "Enviando"), ("pending", "Pendiente de ARCA"), ("authorized", "Autorizada"), ("rejected", "Rechazada"), ("error", "Con error")]
    booking = models.ForeignKey(Booking, on_delete=models.PROTECT, related_name="invoices")
    kind = models.CharField(max_length=2, choices=[("F", "Factura"), ("NC", "Nota de crédito")], default="F")
    credits = models.OneToOneField("self", null=True, blank=True, on_delete=models.PROTECT, related_name="credit_note")
    reference = models.CharField(max_length=120, unique=True)
    attempt = models.PositiveSmallIntegerField(default=1)
    payload = models.JSONField(default=dict)
    remote_id = models.PositiveIntegerField(null=True, blank=True)
    status = models.CharField(max_length=10, choices=STATUS, default="sending")
    type_name = models.CharField(max_length=40, blank=True)
    number = models.CharField(max_length=20, blank=True)
    cae = models.CharField(max_length=14, blank=True)
    total = models.DecimalField(max_digits=12, decimal_places=2)
    error = models.CharField(max_length=300, blank=True)
    next_try = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


# ---------------------------------------------------------------- avisos
class Message(models.Model):
    """Cola de mails. `key` evita mandar dos veces lo mismo."""
    key = models.CharField(max_length=120, unique=True)
    kind = models.CharField(max_length=16)
    booking = models.ForeignKey(Booking, null=True, blank=True, on_delete=models.CASCADE, related_name="messages")
    to = models.EmailField()
    subject = models.CharField(max_length=160)
    body = models.TextField()
    button = models.CharField(max_length=60, blank=True)
    url = models.CharField(max_length=400, blank=True)
    status = models.CharField(max_length=8, default="pending", choices=[("pending", "En cola"), ("sent", "Enviado"), ("error", "Con error"), ("skipped", "No se mandó")])
    attempts = models.PositiveSmallIntegerField(default=0)
    detail = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
