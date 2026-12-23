"""Calendarios iCal: lee los de Booking, Airbnb, etc. como bloqueos y publica el nuestro para que ellos lo lean.

iCal no es instantáneo: cada canal lee cuando quiere (suele tardar horas). Baja el riesgo de sobreventa, no lo elimina.
"""
import ipaddress
import logging
import re
import socket
from datetime import date, datetime, timedelta
from urllib.parse import urljoin, urlparse
from zoneinfo import ZoneInfo

import requests
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from .models import Block, Booking, CalendarFeed

logger = logging.getLogger("hostelar")
MAX_BYTES = 2 * 1024 * 1024
OWN_UID = "@hostelar"
EVERY = timedelta(minutes=15)


class FeedError(Exception):
    pass


def check_url(url):
    """Solo https hacia direcciones públicas: el hotel escribe esta URL y la abre nuestro servidor."""
    p = urlparse(url or "")
    if p.scheme != "https" or not p.hostname or p.port not in (None, 443):
        raise FeedError("El link tiene que empezar con https://")
    try:
        ips = {i[4][0] for i in socket.getaddrinfo(p.hostname, 443)}
    except OSError as e:
        raise FeedError("No encontramos ese sitio.") from e
    if not all(ipaddress.ip_address(ip.split("%")[0]).is_global for ip in ips):
        raise FeedError("Ese link no es de un sitio público.")


def fetch(url):
    try:
        for _ in range(4):
            check_url(url)
            with requests.get(url, timeout=12, stream=True, allow_redirects=False, headers={"User-Agent": "Hostelar"}) as r:
                if r.is_redirect:
                    url = urljoin(url, r.headers["location"])
                    continue
                if r.status_code != 200:
                    raise FeedError(f"El canal respondió {r.status_code}. Volvé a copiar el link.")
                data = b""
                for chunk in r.iter_content(65536):
                    data += chunk
                    if len(data) > MAX_BYTES:
                        raise FeedError("El calendario es demasiado grande.")
                text = data.decode("utf-8", "replace")
                if "BEGIN:VCALENDAR" not in text:
                    raise FeedError("Ese link no es un calendario iCal.")
                return text
    except requests.RequestException as e:
        raise FeedError("El canal no responde.") from e
    raise FeedError("El link redirige demasiadas veces.")


def _day(params, value):
    m = re.match(r"(\d{8})(?:T(\d{6})(Z)?)?", value)
    if not m:
        raise ValueError(value)
    d = datetime.strptime(m[1], "%Y%m%d")
    if m[3]:  # en UTC: puede caer en otro día acá
        d = datetime.strptime(m[1] + m[2], "%Y%m%d%H%M%S").replace(tzinfo=ZoneInfo("UTC")).astimezone(timezone.get_current_timezone())
    return d.date() if isinstance(d, datetime) else d


def parse(text):
    """[(uid, inicio, fin, título)] de los eventos vigentes. Lo que no se entiende se saltea."""
    lines = re.sub(r"\r?\n[ \t]", "", text).splitlines()
    out, ev = [], None
    for line in lines:
        if line == "BEGIN:VEVENT":
            ev = {}
        elif line == "END:VEVENT" and ev is not None:
            try:
                start = _day(*ev["DTSTART"])
                end = _day(*ev["DTEND"]) if "DTEND" in ev else start + timedelta(days=1)
                if ev.get("STATUS", ("", ""))[1].upper() != "CANCELLED":
                    end = max(end, start + timedelta(days=1))
                    uid = ev.get("UID", ("", f"{start}{end}"))[1][:250]
                    title = re.sub(r"\\([,;\\])", r"\1", ev.get("SUMMARY", ("", ""))[1])[:160]
                    out.append((uid, start, end, title))
            except (KeyError, ValueError):
                pass
            ev = None
        elif ev is not None and ":" in line:
            head, value = line.split(":", 1)
            name, _, params = head.partition(";")
            ev[name.upper()] = (params, value.strip())
    return out


def sync(feed):
    """Trae el calendario del canal. Devuelve cuántos bloqueos quedaron; el error queda guardado en el canal."""
    feed.last_sync = timezone.now()
    try:
        events = parse(fetch(feed.url))
    except FeedError as e:
        # No se borra nada: es peor liberar fechas vendidas que tener un calendario de hace un rato
        feed.last_error = str(e)[:200]
        feed.save(update_fields=["last_sync", "last_error"])
        return None
    today, keep = timezone.localdate(), []
    own = Booking.objects.filter(room=feed.room, bed=feed.bed)
    with transaction.atomic():
        for uid, start, end, title in events:
            if end <= today or uid.endswith(OWN_UID):
                continue
            clash = own.filter(Booking.overlapping(start, end)).exists()
            if clash and "not available" in title.lower():
                continue  # el canal nos devuelve como bloqueo una reserva que ya es nuestra
            b, _ = Block.objects.update_or_create(feed=feed, uid=uid, defaults={
                "room": feed.room, "bed": feed.bed, "start": start, "end": end, "source": "ical", "reason": feed.name, "conflict": clash})
            keep.append(b.pk)
        feed.blocks.exclude(pk__in=keep).filter(end__gt=today).delete()
        feed.last_error = ""
        feed.save(update_fields=["last_sync", "last_error"])
    return len(keep)


def sync_due():
    n = 0
    for f in CalendarFeed.objects.filter(is_active=True).exclude(url="").filter(
            Q(last_sync__isnull=True) | Q(last_sync__lte=timezone.now() - EVERY)).select_related("room", "bed"):
        try:
            n += sync(f) is not None
        except Exception:  # noqa: BLE001 - un canal roto no frena a los demás
            logger.exception("Calendario %s", f.pk)
    return n


def export(feed):
    """Nuestro calendario para ese canal: reservas y bloqueos, sin los que vinieron de él. Sin datos de huéspedes."""
    since = timezone.localdate() - timedelta(days=30)
    unit = Q(bed__isnull=True) | Q(bed=feed.bed) if feed.bed_id else Q(bed__isnull=True)
    rows = [(f"r{pk}", a, b) for pk, a, b in Booking.objects.filter(Booking.overlapping(since, date.max), room=feed.room).filter(unit)
            .values_list("pk", "check_in", "check_out")]
    rows += [(f"b{pk}", a, b) for pk, a, b in Block.objects.filter(room=feed.room, end__gt=since).filter(unit).exclude(feed=feed)
             .values_list("pk", "start", "end")]
    stamp = timezone.now().strftime("%Y%m%dT%H%M%SZ")
    out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CoreX//Hostelar//ES", "CALSCALE:GREGORIAN"]
    for uid, a, b in rows:
        out += ["BEGIN:VEVENT", f"UID:{uid}-{feed.room_id}{OWN_UID}", f"DTSTAMP:{stamp}", f"DTSTART;VALUE=DATE:{a:%Y%m%d}",
                f"DTEND;VALUE=DATE:{b:%Y%m%d}", "SUMMARY:Reservado", "END:VEVENT"]
    return "\r\n".join(out + ["END:VCALENDAR", ""])
