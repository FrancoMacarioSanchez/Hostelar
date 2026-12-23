"""Panel del hotel: calendario, tarifas, canales, tareas, cuenta de la reserva, caja, facturas, pedidos, reseñas y equipo."""
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response

from hostelar.crypto import NoKey, encrypt

from . import account, facturar, ical, mailer, mercadopago
from .auth import IsHotelOwner, IsHotelStaff, IsHotelTeam, who
from .models import (Block, Booking, CalendarFeed, CashMovement, CashShift, Charge, Invoice, Message, Payment, RateRule, Review, Room, Service,
                     ServiceRequest, Task)
from .rates import Pricer
from .services import booked
from .serializers import (BlockSerializer, CalendarFeedSerializer, RateRuleSerializer, ReviewSerializer, ServiceRequestSerializer,
                          TaskSerializer)


def bad(msg, status=400):
    return Response({"detail": msg}, status=status)


def dec(v):
    """Decimal finito con dos decimales, o None si no es un número."""
    try:
        d = Decimal(str(v).replace(",", "."))
        return d.quantize(Decimal("0.01")) if d.is_finite() and abs(d) < Decimal("9999999999") else None
    except InvalidOperation:
        return None


# ---------------------------------------------------------------- calendario
@api_view(["GET"])
@permission_classes([IsHotelStaff])
def calendar(request):
    """Filas (habitación privada o cama) con reservas y bloqueos entre `from` y `from` + `days`."""
    p = request.query_params
    try:
        d0 = date.fromisoformat(p.get("from") or timezone.localdate().isoformat())
        days = max(7, min(int(p.get("days") or 21), 62))
    except ValueError:
        return bad("Fecha inválida.")
    d1 = d0 + timedelta(days=days)
    pricer, units = Pricer(), []
    for r in Room.objects.filter(is_active=True).prefetch_related("beds"):
        for bed in ([None] if r.kind == Room.PRIVATE else [b for b in r.beds.all() if b.is_active]):
            units.append({"room": r.id, "bed": bed.id if bed else None, "name": r.name, "label": bed.label if bed else "",
                          "clean": (bed or r).clean_status,
                          "prices": [int(Decimal(n["price"])) for n in pricer.quote(r, bed, d0, d1)["nightly"]]})
    bookings = [{"id": b.id, "room": b.room_id, "bed": b.bed_id, "guest": b.guest_name, "from": b.check_in, "to": b.check_out,
                 "status": b.status, "total": b.total, "source": b.source}
                for b in Booking.objects.filter(check_in__lt=d1, check_out__gt=d0).exclude(status="cancelled")
                if not (b.status == "awaiting" and b.hold_until and b.hold_until < timezone.now())]
    return Response({"from": d0, "days": days, "units": units, "bookings": bookings,
                     "blocks": BlockSerializer(Block.objects.filter(start__lt=d1, end__gt=d0), many=True).data})


class RateRuleViewSet(viewsets.ModelViewSet):
    permission_classes = [IsHotelStaff]
    queryset = RateRule.objects.select_related("room")
    serializer_class = RateRuleSerializer


class BlockViewSet(viewsets.ModelViewSet):
    permission_classes = [IsHotelStaff]
    queryset = Block.objects.exclude(source="ical")
    serializer_class = BlockSerializer
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]


class CalendarFeedViewSet(viewsets.ModelViewSet):
    permission_classes = [IsHotelStaff]
    queryset = CalendarFeed.objects.select_related("room", "bed")
    serializer_class = CalendarFeedSerializer

    def _sync(self, feed):
        if feed.url and feed.is_active:
            ical.sync(feed)

    def perform_create(self, s):
        self._sync(s.save())

    def perform_update(self, s):
        self._sync(s.save())

    @action(detail=True, methods=["post"])
    def sync(self, request, pk=None):
        f = self.get_object()
        if not f.url:
            return bad("Pegá primero el link del calendario del canal.")
        ical.sync(f)
        return Response(self.get_serializer(f).data)


# ---------------------------------------------------------------- tareas (limpieza ve solo esto)
class TaskViewSet(viewsets.ModelViewSet):
    permission_classes = [IsHotelTeam]
    queryset = Task.objects.select_related("room", "bed", "block")
    serializer_class = TaskSerializer
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action == "list" and self.request.query_params.get("all") != "1":
            recent = timezone.now() - timedelta(hours=20)
            qs = qs.exclude(status="done", done_at__lt=recent)
        return qs

    def _assign(self, s):
        uid = s.validated_data.get("assignee_id", ...)
        if uid is ...:
            return {}
        u = self.request.tenant.staff.filter(pk=uid).first() if uid else None
        return {"assignee_id": u.pk if u else None, "assignee_name": (u.get_full_name() or u.email)[:120] if u else ""}

    def create(self, request, *args, **kwargs):
        s = self.get_serializer(data=request.data)
        s.is_valid(raise_exception=True)
        until = request.data.get("block_until")
        with transaction.atomic():
            t = s.save(**self._assign(s))
            if until and t.room_id:
                try:
                    end = date.fromisoformat(str(until))
                except ValueError:
                    transaction.set_rollback(True)
                    return bad("Fecha inválida.")
                if end <= t.due:
                    transaction.set_rollback(True)
                    return bad("El bloqueo tiene que terminar después de la fecha de la tarea.")
                if booked(t.room, t.bed, t.due, end):
                    transaction.set_rollback(True)
                    return bad("Hay una reserva en esas fechas. Movela antes de sacar la habitación de la venta.")
                t.block = Block.objects.create(room=t.room, bed=t.bed, start=t.due, end=end, source="repair", reason=t.title or "Arreglo")
                t.save(update_fields=["block"])
        return Response(self.get_serializer(t).data, status=201)

    @transaction.atomic
    def perform_update(self, s):
        before = s.instance.status
        # Limpieza cambia el estado y las notas, nada más
        if self.request.user.role == "cleaning":
            for k in set(s.validated_data) - {"status", "notes"}:
                s.validated_data.pop(k)
        t = s.save(**self._assign(s))
        if t.status == before:
            return
        done = t.status == "done"
        t.done_at, t.done_by = (timezone.now(), who(self.request)) if done else (None, "")
        t.save(update_fields=["done_at", "done_by"])
        unit = t.bed or t.room
        if t.kind == "clean" and unit:
            type(unit).objects.filter(pk=unit.pk).update(clean_status={"todo": "dirty", "doing": "cleaning", "done": "clean"}[t.status])
        if done and t.block_id and t.block.end > timezone.localdate():
            # El arreglo terminó antes: la habitación se vuelve a vender desde hoy
            if t.block.start >= timezone.localdate():
                t.block.delete()
            else:
                Block.objects.filter(pk=t.block_id).update(end=timezone.localdate())

    def destroy(self, request, *args, **kwargs):
        if request.user.role == "cleaning":
            return bad("No podés borrar tareas.", 403)
        t = self.get_object()
        if t.block_id:
            t.block.delete()
        t.delete()
        return Response(status=204)


@api_view(["GET"])
@permission_classes([IsHotelTeam])
def housekeeping(request):
    """Estado de limpieza de cada unidad y quién sale o entra hoy."""
    today, units = timezone.localdate(), []
    live = list(Booking.objects.filter(Booking.overlapping(today - timedelta(days=1), today + timedelta(days=1))))
    key = lambda x: (x.room_id, x.bed_id)
    out = {key(b) for b in live if b.check_out == today}
    arriving = {key(b) for b in live if b.check_in == today}
    inside = {key(b) for b in live if b.status == "checked_in"}
    for r in Room.objects.filter(is_active=True).prefetch_related("beds"):
        for bed in ([None] if r.kind == Room.PRIVATE else [b for b in r.beds.all() if b.is_active]):
            k = (r.id, bed.id if bed else None)
            units.append({"room": k[0], "bed": k[1], "name": r.name, "label": bed.label if bed else "", "floor": r.floor,
                          "clean": (bed or r).clean_status, "leaves": k in out, "arrives": k in arriving, "occupied": k in inside})
    return Response({"units": units, "team": [{"id": u.pk, "name": u.get_full_name() or u.email, "role": u.role}
                                               for u in request.tenant.staff.filter(is_active=True).order_by("first_name")]})


# ---------------------------------------------------------------- cuenta de la reserva
def payment_dict(p):
    return {"id": p.id, "amount": p.amount, "method": p.method, "method_label": p.get_method_display(), "status": p.status,
            "status_label": p.get_status_display(), "note": p.note, "created_at": p.created_at, "created_by": p.created_by}


def invoice_dict(k):
    return {"id": k.id, "kind": k.kind, "name": k.type_name or k.get_kind_display(), "number": k.number, "status": k.status,
            "status_label": k.get_status_display(), "total": k.total, "error": k.error, "cae": k.cae, "created_at": k.created_at}


def account_dict(b, hotel):
    from . import facturar
    return {**account.totals(b), "booking": b.id, "guest_name": b.guest_name, "unit": b.unit_name, "nights": b.nights, "status": b.status,
            "deposit": b.deposit, "hold_until": b.hold_until, "cancel_reason": b.cancel_reason,
            "charges_list": [{"id": c.id, "description": c.description, "quantity": c.quantity, "unit_price": c.unit_price, "total": c.total,
                              "created_at": c.created_at, "created_by": c.created_by} for c in b.charges.all()],
            "payments": [payment_dict(p) for p in b.payments.all()], "invoices": [invoice_dict(k) for k in b.invoices.all()],
            "messages": [{"id": m.id, "subject": m.subject, "status": m.status, "status_label": m.get_status_display(), "at": m.sent_at or m.created_at,
                          "detail": m.detail} for m in b.messages.all()[:10]],
            "whatsapp": mailer.whatsapp_links(b), "portal_url": mercadopago.portal_url(hotel, b),
            "receiver": facturar.suggest_receiver(b), "can_invoice": bool(facturar.link()), "can_pay_online": bool(hotel.mp_token_enc) and hotel.currency == "ARS"}


def _booking(pk):
    return get_object_or_404(Booking.objects.select_related("room", "bed", "guest"), pk=pk)


@api_view(["GET"])
@permission_classes([IsHotelStaff])
def booking_account(request, pk):
    return Response(account_dict(_booking(pk), request.tenant))


@api_view(["POST"])
@permission_classes([IsHotelStaff])
def add_charge(request, pk):
    b, d = _booking(pk), request.data
    s = Service.objects.filter(pk=d["service"]).first() if d.get("service") else None
    desc = str(d.get("description") or (s.name if s else "")).strip()[:120]
    price = dec(d["unit_price"]) if d.get("unit_price") not in (None, "") else (s.price if s else None)
    try:
        qty = int(d.get("quantity") or 1)
    except ValueError:
        qty = 0
    if not desc:
        return bad("Contá qué consumió.")
    if price is None or price < 0:
        return bad("Poné el precio.")
    if not 1 <= qty <= 999:
        return bad("La cantidad tiene que ser 1 o más.")
    if _invoiced(b):
        return bad(ALREADY)
    Charge.objects.create(booking=b, service=s, description=desc, quantity=qty, unit_price=price, created_by=who(request))
    return Response(account_dict(b, request.tenant), status=201)


ALREADY = "La cuenta ya está facturada. Hacé primero la nota de crédito."


def _invoiced(b):
    k = facturar.live_invoice(b)
    return bool(k and k.status in ("authorized", "pending", "sending"))


@api_view(["DELETE"])
@permission_classes([IsHotelStaff])
def delete_charge(request, pk, charge):
    b = _booking(pk)
    if _invoiced(b):
        return bad(ALREADY)
    get_object_or_404(Charge, pk=charge, booking=b).delete()
    return Response(account_dict(b, request.tenant))


@api_view(["POST"])
@permission_classes([IsHotelStaff])
def add_payment(request, pk):
    """{amount, method, note}. Monto negativo = devolución de plata."""
    b, d = _booking(pk), request.data
    amount, method = dec(d.get("amount")), d.get("method") or "cash"
    if not amount:
        return bad("Poné el monto.")
    if method not in dict(Payment.METHODS):
        return bad("Elegí el medio de pago.")
    if amount < 0 and -amount > account.paid(b):
        return bad("No podés devolver más de lo que pagó.")
    if method == "cash" and not account.open_shift():
        return bad("Abrí la caja para cobrar en efectivo.", 409)
    before = b.status
    with transaction.atomic():
        account.pay(b, amount, method, who(request), str(d.get("note") or ""))
        # Pagó por otro medio lo que esperábamos online: queda confirmada, si el lugar sigue libre
        if b.status == "awaiting" and account.paid(b) >= b.deposit:
            from . import services
            try:
                services.ensure_free(b.room, b.bed, b.check_in, b.check_out, exclude=b.pk)
            except services.Clash as e:
                transaction.set_rollback(True)
                return bad(str(e), 409)
            b.status = "confirmed"
            b.save(update_fields=["status"])
            services.on_status_change(b, before)
    return Response(account_dict(b, request.tenant), status=201)


@api_view(["PATCH"])
@permission_classes([IsHotelStaff])
def edit_payment(request, pk, payment):
    """Anular un pago mal cargado o marcar como devuelto uno que había que devolver."""
    b = _booking(pk)
    p, st = get_object_or_404(Payment, pk=payment, booking=b), request.data.get("status")
    if st == "refunded" and p.status == "to_refund":
        p.status = "refunded"
    elif st == "void" and p.status == "ok" and p.method != "mercadopago":
        if p.shift_id and not p.shift.is_open:
            return bad("Ese pago es de una caja ya cerrada. Cargá una devolución.")
        p.status = "void"
    else:
        return bad("Ese cambio no se puede hacer.")
    p.save(update_fields=["status"])
    return Response(account_dict(b, request.tenant))


@api_view(["POST"])
@permission_classes([IsHotelStaff])
def resend(request, pk):
    """Vuelve a poner en la cola los mails de la reserva que fallaron."""
    b = _booking(pk)
    b.messages.filter(status="error").update(status="pending", attempts=0)
    return Response(account_dict(b, request.tenant))


@api_view(["POST"])
@permission_classes([IsHotelStaff])
def invoice_booking(request, pk):
    b = _booking(pk)
    try:
        k = facturar.invoice(b, request.data.get("receiver") if isinstance(request.data.get("receiver"), dict) else None)
    except facturar.InvoiceError as e:
        return bad(str(e))
    return Response({**account_dict(b, request.tenant), "invoice": invoice_dict(k)})


@api_view(["GET", "POST"])
@permission_classes([IsHotelStaff])
def invoice_detail(request, pk):
    """GET: link al PDF. POST: nota de crédito."""
    k = get_object_or_404(Invoice.objects.select_related("booking"), pk=pk)
    try:
        if request.method == "GET":
            return Response({"url": facturar.pdf(k)})
        facturar.credit_note(k)
    except facturar.InvoiceError as e:
        return bad(str(e))
    return Response(account_dict(_booking(k.booking_id), request.tenant))


# ---------------------------------------------------------------- caja
def shift_dict(s, detail=False):
    d = {"id": s.id, "opened_at": s.opened_at, "opened_by": s.opened_by, "opening": s.opening, "closed_at": s.closed_at, "closed_by": s.closed_by,
         "counted": s.counted, "expected": s.expected if not s.is_open else account.expected_cash(s), "notes": s.notes, "is_open": s.is_open}
    if detail:
        by = {}
        rows = []
        for p in s.payments.filter(status="ok").select_related("booking"):
            by[p.method] = by.get(p.method, Decimal(0)) + p.amount
            rows.append({"at": p.created_at, "concept": p.booking.guest_name, "detail": p.get_method_display(), "amount": p.amount, "by": p.created_by,
                         "booking": p.booking_id})
        for m in s.movements.all():
            rows.append({"at": m.created_at, "concept": m.concept, "detail": "Movimiento de caja", "amount": m.amount, "by": m.created_by})
        d["by_method"] = [{"method": k, "label": dict(Payment.METHODS)[k], "amount": v} for k, v in by.items()]
        d["rows"] = sorted(rows, key=lambda r: r["at"], reverse=True)
    return d


@api_view(["GET", "POST"])
@permission_classes([IsHotelStaff])
def cash(request):
    """GET: caja abierta y últimas cerradas. POST {action: open|move|close, ...}."""
    d, s = request.data, account.open_shift()
    if request.method == "POST":
        act = d.get("action")
        amount = dec(d.get("amount") if d.get("amount") not in (None, "") else 0)
        if amount is None or (act in ("open", "close") and amount < 0):
            return bad("Poné un monto válido.")
        if act == "open":
            try:
                with transaction.atomic():
                    CashShift.objects.create(opened_by=who(request), opening=amount)
            except IntegrityError:
                return bad("Ya hay una caja abierta.", 409)
        elif not s:
            return bad("No hay una caja abierta.", 409)
        elif act == "move":
            concept = str(d.get("concept") or "").strip()[:120]
            if not amount or not concept:
                return bad("Poné el monto y el motivo.")
            CashMovement.objects.create(shift=s, amount=amount, concept=concept, created_by=who(request))
        elif act == "close":
            with transaction.atomic():
                s = CashShift.objects.select_for_update().get(pk=s.pk)
                if not s.is_open:
                    return bad("La caja ya se cerró.", 409)
                s.expected, s.counted, s.closed_at, s.closed_by = account.expected_cash(s), amount, timezone.now(), who(request)
                s.is_open, s.notes = False, str(d.get("notes") or "")[:300]
                s.save()
        else:
            return bad("Acción inválida.")
        s = account.open_shift()
    return Response({"open": shift_dict(s, True) if s else None, "closed": [shift_dict(x) for x in CashShift.objects.filter(is_open=False)[:30]]})


@api_view(["GET"])
@permission_classes([IsHotelStaff])
def cash_detail(request, pk):
    return Response(shift_dict(get_object_or_404(CashShift, pk=pk), True))


# ---------------------------------------------------------------- pedidos y reseñas
class ServiceRequestViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsHotelStaff]
    queryset = ServiceRequest.objects.select_related("booking__room", "booking__bed", "service")
    serializer_class = ServiceRequestSerializer

    @action(detail=True, methods=["post"])
    def answer(self, request, pk=None):
        """{accept: bool, reply}. Aceptado y con precio → va a la cuenta."""
        with transaction.atomic():
            r = get_object_or_404(ServiceRequest.objects.select_for_update(of=("self",)).select_related("booking"), pk=pk)
            if r.status != "new":
                return bad("Ese pedido ya se respondió.", 409)
            ok = bool(request.data.get("accept"))
            price = r.service.price if ok and r.service_id and not r.service.included else None
            if price and _invoiced(r.booking):
                return bad(ALREADY)
            r.status, r.reply = "accepted" if ok else "rejected", str(request.data.get("reply") or "")[:200]
            r.save()
            if price:
                Charge.objects.create(booking=r.booking, service=r.service, description=r.name, quantity=r.quantity, unit_price=price, created_by=who(request))
        return Response(self.get_serializer(r).data)


def refresh_rating(hotel):
    from tenants.models import Hotel
    a = Review.objects.aggregate(r=Avg("rating"), n=Count("id"))
    Hotel.objects.filter(pk=hotel.pk).update(rating=round(a["r"], 2) if a["r"] else None, reviews_count=a["n"])


class ReviewViewSet(viewsets.ReadOnlyModelViewSet):
    """El hotel responde las reseñas; no las puede borrar ni ocultar."""
    permission_classes = [IsHotelStaff]
    queryset = Review.objects.select_related("booking__room", "booking__bed")
    serializer_class = ReviewSerializer

    @action(detail=True, methods=["post"])
    def reply(self, request, pk=None):
        r = self.get_object()
        r.reply = str(request.data.get("reply") or "").strip()[:1000]
        r.replied_at = timezone.now() if r.reply else None
        r.save(update_fields=["reply", "replied_at"])
        return Response(self.get_serializer(r).data)


# ---------------------------------------------------------------- cobros (dueño)
def _collect(hotel):
    l = facturar.link()
    return {"mp": {"connected": bool(hotel.mp_token_enc), "account": hotel.mp_account, "signature": bool(hotel.mp_secret_enc)},
            "deposit_mode": hotel.deposit_mode, "deposit_pct": hotel.deposit_pct, "hold_minutes": hotel.hold_minutes, "currency": hotel.currency,
            "facturar": {"company": l.company, "cuit": l.cuit, "points": l.points, "point": l.point, "vat": l.vat, "ready": l.ready,
                         "missing": l.missing, "error": l.last_error} if l else None,
            "mail": bool(settings.EMAIL_HOST)}


@api_view(["GET"])
@permission_classes([IsHotelStaff])
def collect(request):
    from tenants.models import Hotel
    return Response(_collect(Hotel.objects.get(pk=request.tenant.pk)))


@api_view(["POST", "DELETE"])
@permission_classes([IsHotelOwner])
def collect_mp(request):
    from tenants.models import Hotel
    h = Hotel.objects.get(pk=request.tenant.pk)
    if request.method == "DELETE":
        h.mp_token_enc = h.mp_secret_enc = h.mp_account = ""
        h.deposit_mode = "none"
    else:
        token = str(request.data.get("token") or "").strip()
        if not token:
            return bad("Pegá el Access Token de tu cuenta.")
        try:
            name = mercadopago.check_token(token)
            h.mp_token_enc, h.mp_secret_enc = encrypt(token), encrypt(str(request.data.get("secret") or "").strip())
        except (mercadopago.MPError, NoKey) as e:
            return bad(str(e))
        h.mp_account = name
        if h.deposit_mode == "none":
            h.deposit_mode = "percent"
    h.save()
    return Response(_collect(h))


@api_view(["POST", "PATCH", "DELETE"])
@permission_classes([IsHotelOwner])
def collect_facturar(request):
    try:
        if request.method == "DELETE":
            facturar.disconnect()
        elif request.method == "POST":
            facturar.connect(request.data.get("code"), request.tenant)
        else:
            l = facturar.link()
            if not l:
                return bad("Primero vinculá la empresa.")
            if request.data.get("refresh"):
                facturar.refresh(l)
            if request.data.get("point") in [p["numero"] for p in l.points]:
                l.point = request.data["point"]
            if str(request.data.get("vat")) in ("0", "10.5", "21", "27"):
                l.vat = str(request.data["vat"])
            l.save()
    except (facturar.InvoiceError, NoKey) as e:
        return bad(str(e))
    from tenants.models import Hotel
    return Response(_collect(Hotel.objects.get(pk=request.tenant.pk)))


# ---------------------------------------------------------------- equipo (dueño)
def _user(u):
    return {"id": u.pk, "name": u.get_full_name(), "email": u.email, "role": u.role, "role_label": u.get_role_display(),
            "active": u.has_usable_password()}


@api_view(["GET", "POST"])
@permission_classes([IsHotelOwner])
def team(request):
    from accounts.models import User
    from tenants.corex import link_definir
    if request.method == "GET":
        return Response([_user(u) for u in request.tenant.staff.filter(is_active=True).order_by("pk")])
    email, role = str(request.data.get("email") or "").strip().lower(), request.data.get("role")
    if "@" not in email or role not in ("owner", "staff", "cleaning"):
        return bad("Completá el email y el rol.")
    u = User.objects.filter(username=email).first()
    if u and (u.hotel_id != request.tenant.pk or u.is_active):
        return bad("Ese email ya tiene una cuenta en Hostelar.")
    if not u:
        u = User(username=email, email=email, hotel_id=request.tenant.pk)
    u.role, u.is_active, u.first_name = role, True, str(request.data.get("name") or "")[:30]
    u.set_unusable_password()
    u.save()
    link = link_definir(u)
    mailer.queue(f"invite:{u.pk}:{timezone.now():%Y%m%d%H%M%S}", "invite", email, f"Te sumaron al equipo de {request.tenant.name}",
                 f"Hola {u.first_name}:\n\n{who(request)} te sumó al equipo de {request.tenant.name} en Hostelar. Creá tu contraseña para entrar.",
                 "Crear mi contraseña", link)
    return Response({**_user(u), "link": link}, status=201)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsHotelOwner])
def team_member(request, pk):
    u = get_object_or_404(request.tenant.staff.filter(is_active=True), pk=pk)
    owners = request.tenant.staff.filter(role="owner", is_active=True)
    role = request.data.get("role")
    if u.role == "owner" and owners.count() == 1 and (request.method == "DELETE" or role != "owner"):
        return bad("El hotel necesita al menos un dueño.")
    if request.method == "DELETE":
        u.is_active = False
        u.save(update_fields=["is_active"])
        return Response(status=204)
    if role not in ("owner", "staff", "cleaning"):
        return bad("Rol inválido.")
    u.role = role
    u.save(update_fields=["role"])
    return Response(_user(u))
