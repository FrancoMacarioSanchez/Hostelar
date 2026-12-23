"""
Cobro de reservas con Mercado Pago (Checkout Pro). Cada hotel pega el Access Token de SU cuenta: la plata va directo a él.

El aviso de Mercado Pago nunca se cree por sí solo: se consulta el pago en la API con el token del hotel y se comparan
referencia, moneda y monto antes de confirmar la reserva.
"""
import hashlib
import hmac
import logging
from decimal import ROUND_HALF_UP, Decimal

import requests
from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from hostelar.crypto import decrypt

from . import account, services
from .models import Booking, Payment

logger = logging.getLogger("hostelar")


class MPError(Exception):
    pass


def _call(method, path, token, **kw):
    try:
        r = requests.request(method, settings.MP_API + path, headers={"Authorization": f"Bearer {token}", **kw.pop("headers", {})},
                             timeout=12, **kw)
    except requests.RequestException as e:
        raise MPError("Mercado Pago no responde. Probá de nuevo en unos minutos.") from e
    if r.status_code in (401, 403):
        raise MPError("Mercado Pago rechazó la credencial del hotel.")
    if not r.ok:
        logger.warning("Mercado Pago %s %s: %s %s", method, path, r.status_code, r.text[:300])
        raise MPError("Mercado Pago no pudo procesar el pedido.")
    return r.json()


def check_token(token):
    """Nombre de la cuenta si la credencial sirve."""
    d = _call("GET", "/users/me", token)
    return str(d.get("nickname") or d.get("email") or d.get("id"))[:120]


def deposit_for(hotel, total):
    if not hotel.takes_payments:
        return Decimal(0)
    pct = 100 if hotel.deposit_mode == "full" else hotel.deposit_pct
    # Mercado Pago no acepta centavos en algunas cuentas: se redondea al peso
    return min(total, (total * pct / 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def portal_url(hotel, booking):
    return f"{settings.HOSTELAR_PUBLIC_URL.rstrip('/')}/estadia/{hotel.slug}/{booking.token}"


def due_now(booking):
    """Lo que falta pagar ahora: la seña mientras espera pago; el saldo si ya está confirmada."""
    if booking.status == "awaiting":
        return max(booking.deposit - account.paid(booking), Decimal(0))
    return max(account.totals(booking)["balance"], Decimal(0))


def payment_link(hotel, booking):
    token = decrypt(hotel.mp_token_enc)
    if not token:
        raise MPError("El hotel no tiene Mercado Pago conectado.")
    amount = due_now(booking)
    if amount <= 0:
        raise MPError("No hay nada para pagar.")
    back = portal_url(hotel, booking)
    body = {
        "items": [{"id": str(booking.pk), "title": f"{'Reserva' if booking.status == 'awaiting' else 'Saldo'} en {hotel.name}: {booking.unit_name}"[:250],
                   "quantity": 1, "currency_id": "ARS", "unit_price": float(amount)}],
        "external_reference": booking.token,
        "back_urls": {"success": back, "pending": back, "failure": back},
        "notification_url": f"{settings.HOSTELAR_PUBLIC_URL.rstrip('/')}/api/directory/{hotel.slug}/mp/{booking.token}/",
        "payer": {"name": booking.guest_name, **({"email": booking.guest_email} if booking.guest_email else {})},
    }
    if booking.status == "awaiting":
        # Sin efectivo en Rapipago ni cajeros: se acreditan tarde y el lugar ya se habría liberado
        body["payment_methods"] = {"excluded_payment_types": [{"id": "ticket"}, {"id": "atm"}]}
        body.update(expires=True, expiration_date_to=timezone.localtime(booking.hold_until).isoformat(timespec="milliseconds"))
    if back.startswith("https"):
        body["auto_return"] = "approved"
    return _call("POST", "/checkout/preferences", token, json=body)["init_point"]


def valid_signature(request, payment_id, secret):
    parts = dict(p.strip().split("=", 1) for p in request.headers.get("x-signature", "").split(",") if "=" in p)
    msg = f"id:{str(payment_id).lower()};request-id:{request.headers.get('x-request-id', '')};ts:{parts.get('ts', '')};"
    return hmac.compare_digest(hmac.new(secret.encode(), msg.encode(), hashlib.sha256).hexdigest(), parts.get("v1", ""))


def verify(hotel, booking, payment_id):
    """Consulta el pago y, si está aprobado y es de esta reserva, lo acredita. True si quedó acreditado."""
    token = decrypt(hotel.mp_token_enc)
    if not token or not str(payment_id).isdigit():
        return False
    d = _call("GET", f"/v1/payments/{payment_id}", token)
    if d.get("status") != "approved" or d.get("external_reference") != booking.token or d.get("currency_id") != "ARS":
        return False
    credit(booking, Decimal(str(d.get("transaction_amount") or 0)), str(d["id"]))
    return True


def find(hotel, booking):
    """Red de seguridad: si el aviso no llegó, busca pagos aprobados de la reserva."""
    token = decrypt(hotel.mp_token_enc)
    if not token:
        return False
    d = _call("GET", "/v1/payments/search", token, params={"external_reference": booking.token, "status": "approved"})
    return any([verify(hotel, booking, r["id"]) for r in d.get("results", [])])


def credit(booking, amount, mp_id):
    """Acredita un pago aprobado. Idempotente por mp_id. Si el plazo venció, recupera el lugar si sigue libre."""
    from . import mailer
    if amount <= 0:
        return
    with transaction.atomic():
        b = Booking.objects.select_for_update().get(pk=booking.pk)
        if Payment.objects.filter(mp_id=mp_id).exists():
            return
        before, lost = b.status, b.status == "cancelled"
        expired = b.status == "awaiting" and b.hold_until and b.hold_until < timezone.now()
        released = b.status == "cancelled" and b.cancel_reason == "Venció el plazo para pagar"
        if expired or released:
            try:
                services.ensure_free(b.room, b.bed, b.check_in, b.check_out, exclude=b.pk)
                b.status, b.cancel_reason, lost = "awaiting", "", False
            except services.Clash:
                b.status, b.cancel_reason, lost = "cancelled", "Venció el plazo para pagar", True
        try:
            with transaction.atomic():
                account.pay(b, amount, "mercadopago", "Mercado Pago", mp_id=mp_id, status="to_refund" if lost else "ok",
                            note="Pagó cuando el lugar ya no estaba" if lost else "")
        except IntegrityError:  # el mismo aviso entró dos veces a la vez
            return
        if not lost and b.status == "awaiting" and account.paid(b) >= b.deposit:
            b.status = "confirmed"
        b.save()
        if lost:
            mailer.refund_needed(b, amount)
        else:
            services.on_status_change(b, before)
            if b.status == before:
                mailer.payment_received(b, amount, mp_id)
    booking.refresh_from_db()


def release_expired():
    """Libera las reservas que no se pagaron a tiempo (el lugar ya no cuenta como ocupado desde que vence)."""
    n = 0
    for b in Booking.objects.filter(status="awaiting", hold_until__lt=timezone.now()):
        n += Booking.objects.filter(pk=b.pk, status="awaiting").update(status="cancelled", cancel_reason="Venció el plazo para pagar")
    return n
