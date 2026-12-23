"""Portal del huésped (link con token), pagos, reseñas públicas y calendario para otros canales. Todo sin sesión."""
import json
import logging
from datetime import timedelta

import requests
from django.conf import settings
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.http import HttpResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django_tenants.utils import schema_context
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from hostelar.crypto import decrypt
from tenants.models import Hotel

from . import account, ical, mailer, mercadopago, services
from .models import Booking, CalendarFeed, CheckinRequest, Review, Service, ServiceRequest

logger = logging.getLogger("hostelar")


class PortalThrottle(AnonRateThrottle):
    rate = "120/min"
    scope = "portal"


def _bad(msg, status=400):
    return Response({"detail": msg}, status=status)


def nearby(hotel):
    """Descuentos de comercios de la ciudad (Viajecitos). Si no responde, el portal sale sin esa parte."""
    if not (settings.VIAJECITOS_URL and settings.VIAJAR_API_KEY and hotel.city):
        return None
    key = f"viajecitos:{hotel.city_key}".replace(" ", "_")
    data = cache.get(key)
    if data is None:
        data = {}
        try:
            r = requests.get(settings.VIAJECITOS_URL + "/api/viajar/destino/", params={"q": hotel.city, "limit": 6, "origen": "hostelar"},
                             headers={"X-ViajAR-Key": settings.VIAJAR_API_KEY}, timeout=4)
            if r.ok:
                d = r.json()
                data = {"promos": d.get("promos") or [], "shops": d.get("comercios") or [], "url": d.get("url") or ""}
        except (requests.RequestException, ValueError):
            logger.info("Viajecitos no respondió para %s", hotel.city)
        cache.set(key, data, 600 if data else 60)
    return data if data.get("promos") or data.get("shops") else None


def can_cancel(b, h):
    today = timezone.localdate()
    if b.status in ("awaiting", "pending"):
        return b.check_in >= today
    return b.status == "confirmed" and (b.check_in - today).days >= max(h.cancel_days, 1)


def portal_dict(b, h):
    from tenants.views import brand_dict
    expired = b.status == "awaiting" and b.hold_until and b.hold_until < timezone.now()
    status = "expired" if expired or (b.status == "cancelled" and b.cancel_reason == "Venció el plazo para pagar") else b.status
    live = status in ("confirmed", "checked_in")
    t = account.totals(b)
    ci = b.checkins.exclude(status="rejected").order_by("-id").first()
    review = Review.objects.filter(booking=b).first()
    return {
        "hotel": {"name": h.name, "slug": h.slug, "brand": brand_dict(h), "address": h.address, "city": h.city, "phone": h.phone, "currency": h.currency,
                  "whatsapp": mailer.whatsapp_number(h.phone), "lat": h.lat, "lon": h.lon, "checkin_time": h.checkin_time,
                  "checkout_time": h.checkout_time, "cancellation_policy": h.cancellation_policy, "cancel_days": h.cancel_days},
        "booking": {"guest_name": b.guest_name, "unit": b.unit_name, "check_in": b.check_in, "check_out": b.check_out, "nights": b.nights,
                    "guests": b.guests, "status": status, "hold_until": b.hold_until if status == "awaiting" else None, "deposit": b.deposit},
        "account": {**t, "charges_list": [{"description": c.description, "quantity": c.quantity, "total": c.total} for c in b.charges.all()]},
        "pay": {"online": bool(h.mp_token_enc) and h.currency == "ARS" and status in ("awaiting", "confirmed", "checked_in"),
                "now": mercadopago.due_now(b) if status in ("awaiting", "confirmed", "checked_in") else 0},
        # El wifi y las indicaciones, recién con la reserva confirmada
        "stay": {"wifi_name": h.wifi_name, "wifi_password": h.wifi_password, "rules": h.house_rules, "notes": h.guest_notes} if live else None,
        "checkin": ci.status if ci else "none",
        "can_cancel": can_cancel(b, h),
        "services": [{"id": s.id, "name": s.name, "icon": s.icon, "description": s.description, "schedule": s.schedule, "included": s.included,
                      "price": s.price} for s in Service.objects.filter(is_available=True)] if live and h.modules.get("services", True) else [],
        "requests": [{"id": r.id, "name": r.name, "quantity": r.quantity, "status": r.status, "status_label": r.get_status_display(), "reply": r.reply}
                     for r in b.requests.all()[:20]],
        "review": {"rating": review.rating, "text": review.text, "reply": review.reply} if review else None,
        "can_review": status == "checked_out" and not review and b.check_out >= timezone.localdate() - timedelta(days=60),
        "nearby": nearby(h) if live else None,
    }


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@authentication_classes([])
@throttle_classes([PortalThrottle])
def portal(request, slug, token):
    h = Hotel.objects.filter(slug=slug).first()
    if not h:
        return _bad("No encontramos esa reserva.", 404)
    with schema_context(h.schema_name):
        b = Booking.objects.select_related("room", "bed", "guest").filter(token=token).first()
        if not b:
            return _bad("No encontramos esa reserva.", 404)
        if request.method == "POST":
            fn = ACTIONS.get(str(request.data.get("action")))
            if not fn:
                return _bad("Acción inválida.")
            res = fn(request, h, b)
            if res is not None:
                return res
            b = Booking.objects.select_related("room", "bed", "guest").get(pk=b.pk)
        return Response(portal_dict(b, h))


def _pay(request, h, b):
    if b.status not in ("awaiting", "confirmed", "checked_in") or (b.status == "awaiting" and b.hold_until < timezone.now()):
        return _bad("Esta reserva ya no se puede pagar. Hacé un pedido nuevo.", 409)
    try:
        return Response({"url": mercadopago.payment_link(h, b)})
    except mercadopago.MPError as e:
        return _bad(str(e), 502)


def _check(request, h, b):
    """Al volver de Mercado Pago: si el aviso no llegó, se busca el pago."""
    try:
        mercadopago.find(h, b)
    except mercadopago.MPError:
        pass


def _cancel(request, h, b):
    with transaction.atomic():
        b = Booking.objects.select_for_update().get(pk=b.pk)
        if not can_cancel(b, h):
            return _bad("Ya no se puede cancelar desde acá. Escribile al hotel.", 409)
        before = b.status
        b.status, b.cancel_reason = "cancelled", "La canceló el huésped"
        b.save(update_fields=["status", "cancel_reason"])
        services.on_status_change(b, before)
        if before != "awaiting":
            mailer.cancelled_by_guest(b)


def _checkin(request, h, b):
    if b.status not in ("confirmed", "checked_in"):
        return _bad("La ficha se completa con la reserva confirmada.", 409)
    ci = b.checkins.filter(status="pending").order_by("-id").first()
    if b.checkins.filter(status__in=["submitted", "approved"]).exists():
        return _bad("Ya completaste la ficha.", 409)
    expires = timezone.now() + timedelta(days=3)
    if ci:
        ci.expires_at = expires
        ci.save(update_fields=["expires_at"])
    else:
        ci = CheckinRequest.objects.create(booking=b, label=b.guest_name[:80], token=CheckinRequest.new_token(), expires_at=expires)
    return Response({"token": ci.token})


def _service(request, h, b):
    if b.status not in ("confirmed", "checked_in"):
        return _bad("Los servicios se piden con la reserva confirmada.", 409)
    s = Service.objects.filter(pk=request.data.get("service") or 0, is_available=True).first()
    if not s:
        return _bad("Ese servicio no está disponible.")
    if b.requests.filter(status="new").count() >= 10:
        return _bad("Tenés varios pedidos sin responder. Esperá a que el hotel los vea.", 429)
    try:
        qty = max(1, min(int(request.data.get("quantity") or 1), 20))
    except ValueError:
        qty = 1
    mailer.service_request(ServiceRequest.objects.create(booking=b, service=s, name=s.name, quantity=qty, note=str(request.data.get("note") or "")[:300]))


def _review(request, h, b):
    from .ops import refresh_rating
    try:
        rating = int(request.data.get("rating"))
    except (TypeError, ValueError):
        rating = 0
    if not 1 <= rating <= 5:
        return _bad("Elegí de 1 a 5 estrellas.")
    if b.status != "checked_out" or b.check_out < timezone.localdate() - timedelta(days=60):
        return _bad("La reseña se puede dejar después de la estadía.", 409)
    first, *rest = (b.guest_name or "Huésped").split()
    try:
        with transaction.atomic():
            r = Review.objects.create(booking=b, rating=rating, text=str(request.data.get("text") or "").strip()[:1500],
                                      author=f"{first} {rest[-1][0]}." if rest else first)
    except IntegrityError:
        return _bad("Ya dejaste tu reseña.", 409)
    refresh_rating(h)
    mailer.new_review(r)


ACTIONS = {"pay": _pay, "check": _check, "cancel": _cancel, "checkin": _checkin, "service": _service, "review": _review}


@csrf_exempt
def mp_notice(request, slug, token):
    """Aviso de Mercado Pago. Se verifica consultando el pago: el contenido del aviso no confirma nada."""
    if request.method != "POST":
        return HttpResponse(status=405)
    try:
        body = json.loads(request.body or b"{}")
    except ValueError:
        body = {}
    if not isinstance(body, dict):
        body = {}
    data = body.get("data") if isinstance(body.get("data"), dict) else {}
    kind = body.get("type") or request.GET.get("type") or request.GET.get("topic")
    pid = request.GET.get("data.id") or data.get("id") or request.GET.get("id")
    h = Hotel.objects.filter(slug=slug).first()
    if kind != "payment" or not pid or not h:
        return HttpResponse("ok")
    secret = decrypt(h.mp_secret_enc)
    if secret and "topic" not in request.GET and not mercadopago.valid_signature(request, pid, secret):
        return HttpResponse(status=401)
    with schema_context(h.schema_name):
        b = Booking.objects.select_related("room", "bed").filter(token=token).first()
        if b:
            try:
                mercadopago.verify(h, b, pid)
            except mercadopago.MPError:
                return HttpResponse(status=503)  # Mercado Pago reintenta
    return HttpResponse("ok")


def ical_export(request, slug, token):
    h = Hotel.objects.filter(slug=slug).first()
    if not h:
        return HttpResponse(status=404)
    with schema_context(h.schema_name):
        f = CalendarFeed.objects.select_related("room", "bed").filter(token=token, is_active=True).first()
        if not f:
            return HttpResponse(status=404)
        return HttpResponse(ical.export(f), content_type="text/calendar; charset=utf-8", headers={"Cache-Control": "no-cache"})


def reviews_public(limit=12):
    return [{"rating": r.rating, "text": r.text, "author": r.author, "reply": r.reply, "date": r.created_at.date()} for r in Review.objects.all()[:limit]]
