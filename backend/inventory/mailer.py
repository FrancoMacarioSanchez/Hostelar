"""Avisos por mail y textos de WhatsApp. Todo va a la cola `Message`: nada manda mails durante el pedido web.
La cola la vacía `python manage.py hostelar_tareas` (cron)."""
import logging
import re
from datetime import timedelta
from urllib.parse import quote

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import connection
from django.template.loader import render_to_string
from django.utils import timezone
from django.utils.formats import date_format

from .models import Booking, Message

logger = logging.getLogger("hostelar")
MAX_TRIES = 5


def current_hotel():
    from tenants.models import Hotel
    return Hotel.objects.get(schema_name=connection.schema_name)


def pesos(n, currency="ARS"):
    return f"{'$' if currency == 'ARS' else currency} {n:,.0f}".replace(",", ".")


def day(d):
    return date_format(d, r"l j \d\e F").lower()


def panel_url(path):
    return f"{settings.HOSTELAR_PUBLIC_URL.rstrip('/')}/app/{path}"


def hotel_inbox(hotel):
    if hotel.notify_email or hotel.contact_email:
        return hotel.notify_email or hotel.contact_email
    owner = hotel.staff.filter(role="owner", is_active=True).exclude(email="").first()
    return owner.email if owner else ""


def queue(key, kind, to, subject, body, button="", url="", booking=None):
    if not to:
        return False
    _, created = Message.objects.get_or_create(key=key[:120], defaults={
        "kind": kind, "to": to, "subject": " ".join(subject.split())[:160], "body": body, "button": button, "url": url, "booking": booking})
    return created


def _facts(b, h):
    n = b.nights
    return (f"{b.unit_name}\nLlegada: {day(b.check_in)}, desde las {h.checkin_time}\nSalida: {day(b.check_out)}, hasta las {h.checkout_time}\n"
            f"{n} noche{'s' if n > 1 else ''} · {b.guests} huésped{'es' if b.guests > 1 else ''} · Total {pesos(b.total, h.currency)}")


def _guest(b, kind, subject, text, button="Ver mi reserva", key=None):
    from .mercadopago import portal_url
    h = current_hotel()
    first = (b.guest_name or "").split(" ")[0]
    queue(key or f"{kind}:{b.pk}", kind, b.guest_email, subject.format(hotel=h.name),
          f"Hola {first}:\n\n{text.format(hotel=h.name, datos=_facts(b, h))}", button, portal_url(h, b), b)


def _hotel(b, kind, subject, text, path="reservas", key=None):
    queue(key or f"{kind}:{b.pk}", kind, hotel_inbox(current_hotel()), subject, text, "Abrir en Hostelar", panel_url(path), b)


CHANNEL = {"rumbo": "Rumbo", "viajecitos": "Viajecitos", "web": "la página del hotel", "widget": "tu sitio web"}


def on_request(b):
    """Pedido nuevo desde la web, Rumbo, Viajecitos o el widget."""
    h = current_hotel()
    contact = " · ".join(x for x in (b.guest_email, b.guest_phone) if x)
    if b.status == "awaiting":
        _guest(b, "awaiting", "Falta el pago para confirmar tu reserva en {hotel}",
               f"Te guardamos el lugar hasta las {timezone.localtime(b.hold_until):%H:%M}. Para confirmarla pagá {pesos(b.deposit)}.\n\n{{datos}}",
               "Pagar y confirmar")
        return
    _guest(b, "request", "Recibimos tu pedido de reserva en {hotel}",
           "Recibimos tu pedido. {hotel} lo revisa y te confirma por mail.\n\n{datos}")
    _hotel(b, "new", f"Pedido de reserva: {b.guest_name}, {b.check_in:%d/%m}",
           f"{b.guest_name} pidió una reserva desde {CHANNEL.get(b.source, 'la web')}.\n\n{_facts(b, h)}\n\nContacto: {contact}"
           + (f"\nComentario: {b.notes}" if b.notes else ""))


def on_status(b, before):
    if b.status == "confirmed" and before in ("pending", "awaiting"):
        h = current_hotel()
        _guest(b, "confirmed", "Tu reserva en {hotel} está confirmada", "¡Listo! Te esperamos.\n\n{datos}"
               + (f"\n\nDirección: {', '.join(x for x in (h.address, h.city) if x)}" if h.address else "").replace("{", "{{").replace("}", "}}"),
               key=f"confirmed:{b.pk}:{b.check_in}:{b.check_out}")
        if before == "awaiting":
            _hotel(b, "paid", f"Reserva pagada: {b.guest_name}, {b.check_in:%d/%m}",
                   f"{b.guest_name} pagó {pesos(b.deposit)} y la reserva quedó confirmada.\n\n{_facts(b, h)}")
    elif b.status == "cancelled" and before in ("pending", "confirmed"):
        _guest(b, "cancelled", "Se canceló tu reserva en {hotel}", "Tu reserva quedó cancelada.\n\n{datos}")


def cancelled_by_guest(b):
    _hotel(b, "guest_cancel", f"Cancelaron una reserva: {b.guest_name}, {b.check_in:%d/%m}",
           f"{b.guest_name} canceló desde su portal.\n\n{_facts(b, current_hotel())}")


def payment_received(b, amount, mp_id):
    _guest(b, "payment", "Recibimos tu pago en {hotel}", f"Se acreditó tu pago de {pesos(amount)}.\n\n{{datos}}", key=f"payment:{mp_id}")


def refund_needed(b, amount):
    _hotel(b, "refund", f"Hay un pago para devolver: {b.guest_name}",
           f"{b.guest_name} pagó {pesos(amount)} cuando la reserva ya no estaba vigente y el lugar no estaba libre. "
           "Devolvelo desde tu cuenta de Mercado Pago y marcalo como devuelto en la reserva.", key=f"refund:{b.pk}:{amount}")


def service_request(r):
    _hotel(r.booking, "service", f"{r.booking.guest_name} pidió: {r.name}",
           f"{r.booking.guest_name} ({r.booking.unit_name}) pidió {r.quantity} × {r.name}." + (f"\n\n«{r.note}»" if r.note else ""),
           "pedidos", key=f"service:{r.pk}")


def new_review(r):
    _hotel(r.booking, "review", f"Reseña nueva: {r.rating} de 5", f"{r.author} dejó {r.rating} de 5.\n\n{r.text}".strip(), "resenas")


# ---------------------------------------------------------------- automáticos
def generate():
    h, today = current_hotel(), timezone.localdate()
    n = 0
    if h.msg_before_days:
        # Solo a quien reservó con tiempo: si reservó ayer para mañana, la confirmación recién llegó
        for b in Booking.objects.filter(status="confirmed", check_in__gt=today, check_in__lte=today + timedelta(days=h.msg_before_days),
                                        created_at__lt=timezone.now() - timedelta(hours=24)).exclude(guest_email=""):
            key = f"before:{b.pk}:{b.check_in}"
            if not Message.objects.filter(key=key).exists():
                _guest(b, "before", "Se acerca tu estadía en {hotel}",
                       "Te esperamos. Desde el link podés completar la ficha de ingreso y ver cómo llegar, el wifi y los servicios.\n\n{datos}", key=key)
                n += 1
    if h.msg_after:
        for b in Booking.objects.filter(status="checked_out", check_out__lte=today, check_out__gte=today - timedelta(days=5),
                                        review__isnull=True).exclude(guest_email=""):
            if not Message.objects.filter(key=f"after:{b.pk}").exists():
                _guest(b, "after", "Gracias por alojarte en {hotel}", "Gracias por elegirnos. ¿Nos contás cómo te fue? Te lleva un minuto.",
                       "Dejar una reseña")
                n += 1
    return n


def send_pending(limit=60):
    h, sent = current_hotel(), 0
    for m in Message.objects.filter(status="pending").select_related("booking").order_by("created_at")[:limit]:
        b = m.booking
        # Lo que ya no corresponde no sale (canceló o cambió las fechas mientras esperaba en la cola)
        if m.kind == "before" and (b.status != "confirmed" or not m.key.endswith(str(b.check_in))) or \
                m.kind == "awaiting" and b.status != "awaiting":
            m.status, m.detail = "skipped", "La reserva cambió"
            m.save(update_fields=["status", "detail"])
            continue
        address = settings.DEFAULT_FROM_EMAIL.split("<")[-1].rstrip(">").strip()
        name = re.sub(r'["<>\r\n]', "", h.name)
        to_hotel = m.url.startswith(panel_url(""))
        mail = EmailMultiAlternatives(m.subject, f"{m.body}\n\n{m.button}: {m.url}\n\n{h.name}", f'"{"Hostelar" if to_hotel else name}" <{address}>',
                                      [m.to], reply_to=[b.guest_email if to_hotel else hotel_inbox(h)] if (b and b.guest_email if to_hotel else hotel_inbox(h)) else None)
        mail.attach_alternative(render_to_string("inventory/mail.html", {"m": m, "h": h, "paragraphs": m.body.split("\n\n")}), "text/html")
        try:
            mail.send()
            m.status, m.sent_at, m.detail = "sent", timezone.now(), ""
            sent += 1
        except Exception as e:  # noqa: BLE001 - queda en la cola con el motivo
            m.attempts += 1
            m.detail = f"{type(e).__name__}: {e}"[:300]
            m.status = "error" if m.attempts >= MAX_TRIES else "pending"
        m.save()
    return sent


# ---------------------------------------------------------------- WhatsApp (link wa.me: lo manda la persona del hotel)
def whatsapp_number(phone):
    """Número argentino a formato internacional: 0294 15-412-3456 → 5492944123456. Con + adelante se respeta el país."""
    raw = (phone or "").strip()
    n = re.sub(r"\D", "", raw)
    if raw.startswith("+") and not n.startswith("54"):
        return n
    n = re.sub(r"^00", "", n)
    if n.startswith("54") and len(n) >= 12:
        n = n[2:]
    n = n.lstrip("0")
    if n.startswith("9") and len(n) == 11:
        n = n[1:]
    if len(n) == 12:  # código de área + 15 + número
        for size in (2, 3, 4):
            if n[size:size + 2] == "15":
                n = n[:size] + n[size + 2:]
                break
    return f"549{n}" if len(n) == 10 else ""


def whatsapp_links(b):
    from .mercadopago import portal_url
    number = whatsapp_number(b.guest_phone)
    if not number:
        return []
    h, first = current_hotel(), (b.guest_name or "").split(" ")[0]
    url = portal_url(h, b)
    texts = [("Mandar su link", f"Hola {first}, te escribimos de {h.name}. Acá podés ver tu reserva, completar la ficha de ingreso y pedir servicios: {url}")]
    if b.status in ("pending", "confirmed"):
        texts.insert(0, ("Confirmar reserva" if b.status == "pending" else "Recordar llegada",
                         f"Hola {first}, te escribimos de {h.name}. Te esperamos el {day(b.check_in)} desde las {h.checkin_time} en {b.unit_name}. Los datos están acá: {url}"))
    if b.status == "checked_out":
        texts = [("Pedir reseña", f"Hola {first}, gracias por alojarte en {h.name}. ¿Nos dejás una reseña? {url}")]
    return [{"label": label, "url": f"https://wa.me/{number}?text={quote(t)}"} for label, t in texts]
