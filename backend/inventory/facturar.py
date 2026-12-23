"""Habla con FacturAR: vincular la empresa, facturar la cuenta de una estadía, hacer la nota de crédito y resolver lo que
ARCA dejó pendiente. Mismo contrato que AgendAR (docs/PLUGIN_FACTURAR.md de FacturAR)."""
import logging
from datetime import timedelta
from decimal import Decimal

import requests
from django.conf import settings
from django.db import connection, transaction
from django.utils import timezone

from hostelar.crypto import decrypt, encrypt

from . import account
from .models import Booking, Invoice, InvoiceLink

logger = logging.getLogger("hostelar")
VAT = {"CF": "Consumidor final", "MT": "Monotributo", "RI": "Responsable inscripto", "EX": "Exento"}
WAIT = timedelta(minutes=10)


class InvoiceError(Exception):
    """Con un mensaje para mostrar."""


class NoAnswer(InvoiceError):
    """No se sabe si llegó: se reintenta con la misma referencia, que FacturAR no duplica."""


def _http(method, url, token=None, body=None):
    try:
        r = requests.request(method, url, json=body, timeout=60, allow_redirects=False,
                             headers={"Accept": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})})
    except requests.RequestException as e:
        raise NoAnswer("FacturAR no responde. Probá de nuevo en unos minutos.") from e
    try:
        d = r.json()
    except ValueError:
        d = {}
    if r.status_code >= 500 and r.status_code != 502:
        raise NoAnswer("FacturAR no responde. Probá de nuevo en unos minutos.")
    return r.status_code, d if isinstance(d, dict) else {}


def _msg(code, d):
    return str(d.get("error") or {401: "FacturAR ya no reconoce la conexión. Volvé a vincular la empresa.",
                                  402: "La suscripción de FacturAR no está vigente."}.get(code, "FacturAR no pudo procesar el pedido."))[:300]


def _call(link, method, path, body=None):
    return _http(method, link.base_url.rstrip("/") + "/" + path, decrypt(link.token_enc), body)


def link():
    return InvoiceLink.objects.first()


def connect(code, hotel):
    code = "".join(c for c in str(code or "") if c.isalnum()).upper()
    if len(code) != 8:
        raise InvoiceError("El código tiene 8 letras y números, por ejemplo ABCD-EFGH.")
    encrypt("x")  # si falta la clave del servidor, avisar antes de gastar el código
    status, d = _http("POST", settings.FACTURAR_URL + "/api/v1/plugin/vincular/", body={
        "codigo": code, "sistema": "hostelar", "referencia_externa": hotel.schema_name, "nombre": hotel.name})
    if status != 201 or not d.get("token") or not str(d.get("base_url", "")).startswith("http" if settings.DEBUG else "https://"):
        raise InvoiceError(_msg(status, d) if d.get("error") else "El código no existe, venció o ya se usó. Generá otro en FacturAR.")
    e = d.get("empresa") or {}
    l, _ = InvoiceLink.objects.update_or_create(pk=1, defaults={
        "base_url": d["base_url"], "token_enc": encrypt(d["token"]), "company": str(e.get("nombre") or "")[:160],
        "cuit": str(e.get("cuit") or "")[:11], "last_error": ""})
    try:
        refresh(l)
    except InvoiceError:
        pass  # quedó vinculada; se vuelve a probar desde la pantalla
    return l


def refresh(l):
    try:
        status, d = _call(l, "GET", "plugin/estado/")
        if status != 200:
            raise InvoiceError(_msg(status, d))
    except InvoiceError as e:
        l.ready, l.last_error = False, str(e)[:300]
        l.save(update_fields=["ready", "last_error"])
        raise
    l.company = str(d.get("razon_social") or d.get("empresa") or l.company)[:160]
    l.cuit = str(d.get("cuit") or "")[:11]
    l.points = [{"numero": int(p["numero"]), "descripcion": str(p.get("descripcion") or "")} for p in d.get("puntos_venta") or []]
    numbers = [p["numero"] for p in l.points]
    if l.point not in numbers:
        l.point = numbers[0] if numbers else None
    l.ready, l.missing, l.last_error = bool(d.get("listo_para_facturar")), [str(x)[:200] for x in d.get("faltantes") or []][:20], ""
    l.save()
    return l


def disconnect():
    l = link()
    if not l:
        return
    try:
        _call(l, "DELETE", "plugin/conexion/")
    except InvoiceError:
        pass  # aunque FacturAR no responda, acá se corta igual
    l.delete()


# ------------------------------------------------------------------ emisión
def cuit_ok(v):
    if len(v) != 11 or not v.isdigit():
        return False
    rest = 11 - sum(int(a) * b for a, b in zip(v, (5, 4, 3, 2, 7, 6, 5, 4, 3, 2), strict=False)) % 11
    return int(v[10]) == {11: 0, 10: 9}.get(rest, rest)


def suggest_receiver(booking):
    g = booking.guest
    doc = "".join(c for c in (g.doc_number if g and g.doc_type == "dni" else "") if c.isdigit())
    return {"documento": doc if len(doc) in (7, 8) or cuit_ok(doc) else "", "nombre": booking.guest_name, "condicion_iva": "CF"}


def _receiver(d):
    doc = "".join(c for c in str(d.get("documento") or "") if c.isdigit())
    cond = d.get("condicion_iva") or "CF"
    if cond not in VAT:
        raise InvoiceError("Elegí la condición frente al IVA.")
    if doc and len(doc) not in (7, 8) and not cuit_ok(doc):
        raise InvoiceError("Revisá el número: un DNI tiene 7 u 8 cifras y un CUIT, 11.")
    if cond != "CF" and len(doc) != 11:
        raise InvoiceError("Para esa condición frente al IVA hace falta el CUIT.")
    name = str(d.get("nombre") or "").strip()[:120]
    if doc and not name:
        raise InvoiceError("Escribí el nombre o la razón social.")
    return {"doc_tipo": 99 if not doc else 80 if len(doc) == 11 else 96, "doc_numero": doc or "0",
            "nombre": name if doc else "Consumidor Final", "condicion_iva": cond}


def _ready():
    l = link()
    if not l:
        raise InvoiceError("Primero vinculá tu empresa de FacturAR, en Cobros.")
    if not l.point:
        raise InvoiceError("Tu empresa todavía no tiene un punto de venta habilitado. Revisalo en Cobros.")
    return l


def live_invoice(booking):
    """La factura vigente: la última que no fue anulada con nota de crédito."""
    return booking.invoices.filter(kind="F").exclude(credit_note__status="authorized").last()


def invoice(booking, receiver=None):
    """Factura toda la cuenta (alojamiento y consumos). Se puede llamar más de una vez: si ya está hecha devuelve la misma."""
    l = _ready()
    with transaction.atomic():
        b = Booking.objects.select_for_update().get(pk=booking.pk)  # doble clic: el segundo espera
        k = live_invoice(b)
        if k and k.status == "authorized":
            return k
        if not k or k.status not in ("pending", "sending"):  # pendiente: lo mandado puede haber salido, no se cambia
            t = account.totals(b)
            if t["total"] <= 0 or b.status in ("cancelled", "awaiting"):
                raise InvoiceError("Esta reserva no tiene nada para facturar.")
            items = []
            if b.total > 0:
                items.append({"descripcion": f"Alojamiento {b.unit_name}, {b.check_in:%d/%m/%Y} al {b.check_out:%d/%m/%Y}"[:200],
                              "cantidad": "1", "precio_unitario": str(b.total), "alicuota_iva": l.vat})
            items += [{"descripcion": c.description, "cantidad": str(c.quantity), "precio_unitario": str(c.unit_price), "alicuota_iva": l.vat}
                      for c in b.charges.all() if c.total > 0]
            body = {"clase": "F", "punto_venta": l.point, "receptor": _receiver(receiver if receiver is not None else suggest_receiver(b)),
                    "items": items, "total": str(t["total"]), "emitir": True}
            if not k:
                n = b.invoices.filter(kind="F").count() + 1
                k = Invoice.objects.create(booking=b, kind="F", reference=f"hostelar-{connection.schema_name}-{b.pk}-f{n}", total=t["total"])
            elif k.remote_id and k.payload != body:  # FacturAR guardó un borrador con los datos viejos: va con otra referencia
                _new_reference(k)
            k.payload, k.total = body, t["total"]
            k.save()
    return _send(l, k)


def credit_note(inv):
    l = _ready()
    if inv.kind != "F" or inv.status != "authorized":
        raise InvoiceError("Esa factura no se puede anular.")
    k, _ = Invoice.objects.get_or_create(credits=inv, defaults={
        "booking": inv.booking, "kind": "NC", "reference": f"{inv.reference}-nc", "total": inv.total,
        "payload": {**{f: inv.payload[f] for f in ("punto_venta", "receptor", "items", "total")}, "clase": "NC",
                    "asociado": {"id": inv.remote_id}, "emitir": True}})
    return k if k.status == "authorized" else _send(l, k)


def _new_reference(k):
    k.attempt, k.remote_id = k.attempt + 1, None
    k.reference = f"{k.reference.split('-r')[0]}-r{k.attempt}"


def _send(l, k):
    """La fila ya está guardada antes de llamar: si algo se corta en el medio, queda la referencia para retomar sin duplicar."""
    with transaction.atomic():
        k = Invoice.objects.select_for_update().get(pk=k.pk)
        if k.status != "authorized":
            _resolve(l, k)
    return k


def _resolve(l, k):
    """Manda o consulta el comprobante y guarda cómo quedó. No levanta errores: quedan en la fila."""
    try:
        if k.status == "pending" and k.remote_id:
            code, d = _call(l, "POST", f"comprobantes/{k.remote_id}/verificar/")
            if code == 502:
                raise NoAnswer("ARCA no responde. Lo volvemos a consultar solos.")
        else:
            code, d = _call(l, "POST", "comprobantes/", {**k.payload, "referencia_externa": k.reference})
            if code == 502:
                raise NoAnswer("FacturAR no responde. Lo reintentamos solos.")
    except NoAnswer as e:
        k.status, k.error, k.next_try = "pending", str(e), timezone.now() + WAIT
        k.save()
        return
    r = d.get("comprobante") if isinstance(d.get("comprobante"), dict) else d
    remote = r.get("estado")
    k.remote_id, k.error, k.next_try = r.get("id") or k.remote_id, "", None
    if code in (200, 201) and remote == "autorizado" and r.get("cae"):
        k.status, k.cae, k.number = "authorized", str(r["cae"])[:14], str(r.get("numero_completo") or r.get("numero") or "")[:20]
        k.type_name, k.total = str(r.get("tipo_nombre") or k.get_kind_display())[:40], Decimal(str(r.get("total") or k.total))
    elif code == 202 or remote == "pendiente":
        k.status, k.error, k.next_try = "pending", "ARCA todavía no confirmó. Lo volvemos a consultar solos.", timezone.now() + WAIT
    elif remote == "rechazado":
        k.status, k.error = "rejected", _msg(code, d) if d.get("error") else "ARCA rechazó el comprobante."
        _new_reference(k)
    else:
        k.status, k.error, k.remote_id = "error", _msg(code, d), r.get("id") if remote == "borrador" else None
        logger.warning("FacturAR %s en %s: %s", code, k.reference, k.error)
    k.save()


def pdf(k):
    """Link firmado de FacturAR (vence, por eso se pide cada vez)."""
    l = link()
    if not l or not k.remote_id:
        raise InvoiceError("Vinculá de nuevo la empresa para ver el PDF.")
    code, d = _call(l, "GET", f"comprobantes/{k.remote_id}/")
    if code != 200 or not str(d.get("pdf_url", "")).startswith(l.base_url.split("/api/")[0] + "/"):
        raise InvoiceError(_msg(code, d))
    return d["pdf_url"]


def resolve_pending(limit=5):
    l, n = link(), 0
    if not l:
        return 0
    for pk in list(Invoice.objects.filter(status="pending", next_try__lte=timezone.now()).order_by("next_try").values_list("pk", flat=True)[:limit]):
        with transaction.atomic():
            k = Invoice.objects.select_for_update(skip_locked=True).filter(pk=pk, status="pending").first()
            if k:
                _resolve(l, k)
                n += k.status == "authorized"
    return n
