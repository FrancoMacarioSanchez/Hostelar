"""Seña, tarifas, canales, limpieza, caja, facturas, portal, reseñas y equipo."""
from datetime import date, timedelta
from decimal import Decimal
from unittest import mock

from cryptography.fernet import Fernet
from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from django_tenants.utils import schema_context
from rest_framework.test import APIClient

from inventory import ical, mercadopago
from inventory.models import Block, Booking, CalendarFeed, Payment, Task
from tenants.models import Hotel

D = timezone.localdate() + timedelta(days=40)


def day(n):
    return (D + timedelta(days=n)).isoformat()


@override_settings(CLAVE_CIFRADO=Fernet.generate_key().decode(), HOSTELAR_PUBLIC_URL="https://hostelar.test")
class OperacionTest(TransactionTestCase):
    def setUp(self):
        cache.clear()
        self.c = APIClient()
        self.c.post("/api/signup/", {"hotel_name": "Casa Sur", "email": "a@b.com", "password": "clave1234", "demo": True}, format="json")
        self.slug, self.base = "casa-sur", "/api/h/casa-sur/"
        self.login(self.c, "a@b.com")
        self.pub = APIClient()
        rooms = self.c.get(self.base + "rooms/").json()
        self.suite = next(r for r in rooms if r["kind"] == "private")
        self.dorm = next(r for r in rooms if r["kind"] == "dorm")
        self.h = Hotel.objects.get(slug=self.slug)

    def tearDown(self):
        for h in Hotel.objects.all():
            h.delete(force_drop=True)

    def login(self, c, email, password="clave1234"):
        t = c.post("/api/auth/login/", {"username": email, "password": password}, format="json").json()
        c.credentials(HTTP_AUTHORIZATION="Bearer " + t["access"])

    def post(self, path, body=None, code=200, method="post"):
        r = getattr(self.c, method)(self.base + path, body or {}, format="json")
        self.assertEqual(r.status_code, code, r.content)
        return r.json() if r.content else None

    def ask(self, code=201, **kw):
        r = self.pub.post(f"/api/directory/{self.slug}/request/", {
            "room": self.suite["id"], "guest_name": "Ana Paz", "guest_email": "ana@mail.com", "guest_phone": "0294 15-412-3456",
            "check_in": day(0), "check_out": day(2), **kw}, format="json")
        self.assertEqual(r.status_code, code, r.content)
        return r.json()

    def portal(self, token, code=200, **body):
        url = f"/api/directory/{self.slug}/estadia/{token}/"
        r = self.pub.post(url, body, format="json") if body else self.pub.get(url)
        self.assertEqual(r.status_code, code, r.content)
        return r.json()

    def take_payments(self, **kw):
        with mock.patch.object(mercadopago, "_call", return_value={"nickname": "CASASUR"}):
            d = self.post("collect/mercadopago/", {"token": "APP-1"})
        self.assertTrue(d["mp"]["connected"])
        self.assertEqual(d["deposit_mode"], "percent")
        self.post("settings/", kw or {"deposit_pct": 50}, method="patch")

    # ------------------------------------------------------------ tarifas
    def test_tarifas(self):
        self.post("rates/", {"name": "Verano", "start": day(0), "end": day(1), "price": "100000", "min_nights": 2}, 201)
        self.post("rates/", {"name": "Suite +10", "room": self.suite["id"], "adjust_pct": 10, "priority": 5}, 201)
        self.post("rates/", {"name": "Nada"}, 400)
        self.post("rates/", {"name": "Al revés", "start": day(3), "end": day(1), "price": 1}, 400)
        # una noche no llega al mínimo: sale de la búsqueda pública y el pedido se rechaza
        q = f"/api/directory/{self.slug}/availability/?check_in={day(0)}&check_out={day(1)}"
        self.assertEqual(self.pub.get(q).json()["results"], [])
        self.assertIn("2 noches", self.ask(400, check_out=day(1))["detail"])
        b = self.ask()
        self.assertEqual(Decimal(b["total"]), Decimal("149600"))  # la prioridad 5 pisa el precio: 68.000 + 10 %
        self.post("settings/", {"stay_discounts": [{"nights": 7, "pct": 10}]}, method="patch")
        self.post("settings/", {"stay_discounts": [{"nights": 7, "pct": 200}]}, 400, "patch")
        self.assertEqual(Decimal(self.ask(check_in=day(10), check_out=day(17))["total"]), Decimal("471240"))
        # cambiar una tarifa no toca lo reservado, ni siquiera al editar las notas
        rid = self.c.get(self.base + "rates/").json()[0]["id"]
        self.c.delete(f"{self.base}rates/{rid}/")
        r = self.post(f"bookings/{b['id']}/", {"notes": "hola"}, method="patch")
        self.assertEqual(Decimal(r["total"]), Decimal("149600"))
        r = self.post(f"bookings/{b['id']}/", {"manual_total": "90000"}, method="patch")
        self.assertEqual(Decimal(r["total"]), Decimal("90000"))

    # ------------------------------------------------------------ seña
    def test_sena_confirma_sola(self):
        self.take_payments()
        with mock.patch.object(mercadopago, "_call", return_value={"init_point": "https://mp/x"}) as call:
            b = self.ask()
        self.assertEqual((b["status"], b["pay_url"], Decimal(b["deposit"])), ("awaiting", "https://mp/x", Decimal(68000)))
        body = call.call_args.kwargs["json"]
        token = body["external_reference"]
        self.assertEqual(b["portal"], f"/estadia/{self.slug}/{token}")
        self.assertEqual(body["items"][0]["unit_price"], 68000.0)
        self.ask(400)  # el lugar queda guardado mientras paga
        hook = f"/api/directory/{self.slug}/mp/{token}/"
        pay = {"id": 77, "status": "approved", "external_reference": token, "currency_id": "ARS", "transaction_amount": 68000}
        # un aviso con el pago de otra reserva no confirma nada
        with mock.patch.object(mercadopago, "_call", return_value={**pay, "external_reference": "otra"}):
            self.assertEqual(self.pub.post(hook, {"type": "payment", "data": {"id": "77"}}, format="json").status_code, 200)
        self.assertEqual(self.portal(token)["booking"]["status"], "awaiting")
        self.assertIsNone(self.portal(token)["stay"])
        with mock.patch.object(mercadopago, "_call", return_value=pay):
            for _ in range(2):  # Mercado Pago avisa más de una vez
                self.pub.post(hook, {"type": "payment", "data": {"id": "77"}}, format="json")
        p = self.portal(token)
        self.assertEqual((p["booking"]["status"], Decimal(p["account"]["paid"]), Decimal(p["account"]["balance"])), ("confirmed", 68000, 68000))
        self.assertIsNotNone(p["stay"])
        call_command("hostelar_tareas")
        subjects = [m.subject for m in mail.outbox]
        self.assertIn("Tu reserva en Casa Sur está confirmada", subjects)
        self.assertTrue(any(s.startswith("Reserva pagada") for s in subjects))
        self.assertFalse(any("Falta el pago" in s for s in subjects))  # ya no corresponde
        n = len(mail.outbox)
        call_command("hostelar_tareas")
        self.assertEqual(len(mail.outbox), n)

    def test_sena_vencida(self):
        self.take_payments()
        with mock.patch.object(mercadopago, "_call", return_value={"init_point": "https://mp/x"}):
            b = self.ask()
        with schema_context(self.h.schema_name):
            Booking.objects.filter(pk=b["id"]).update(hold_until=timezone.now() - timedelta(minutes=30))
        token = b["portal"].split("/")[-1]
        self.assertEqual(self.portal(token)["booking"]["status"], "expired")
        self.portal(token, 409, action="pay")
        with mock.patch.object(mercadopago, "_call", return_value={"results": []}):
            call_command("hostelar_tareas")
        with mock.patch.object(mercadopago, "_call", return_value={"init_point": "https://mp/y"}):
            other = self.ask(guest_name="Beto")  # el lugar volvió a estar libre
        # pagó tarde y el lugar ya es de otro: queda para devolver y se avisa al hotel
        with schema_context(self.h.schema_name):
            mercadopago.credit(Booking.objects.get(pk=b["id"]), Decimal(68000), "99")
            self.assertEqual(Payment.objects.get(mp_id="99").status, "to_refund")
        self.assertEqual(self.c.get(self.base + "dashboard/").json()["to_refund"], 1)
        self.assertEqual(other["status"], "awaiting")

    def test_firma_del_aviso(self):
        self.take_payments()
        with mock.patch.object(mercadopago, "_call", return_value={"nickname": "X", "init_point": "https://mp/x"}):
            self.post("collect/mercadopago/", {"token": "APP-1", "secret": "s"})
            token = self.ask()["portal"].split("/")[-1]
        r = self.pub.post(f"/api/directory/{self.slug}/mp/{token}/", {"type": "payment", "data": {"id": "1"}}, format="json")
        self.assertEqual(r.status_code, 401)

    # ------------------------------------------------------------ avisos sin pago online
    def test_pedido_y_avisos(self):
        b = self.ask(widget=True)
        self.assertEqual(b["status"], "pending")
        call_command("hostelar_tareas")
        to = {(m.to[0], m.reply_to[0] if m.reply_to else "") for m in mail.outbox}
        self.assertEqual(to, {("ana@mail.com", "a@b.com"), ("a@b.com", "ana@mail.com")})
        self.assertEqual(self.c.get(f"{self.base}bookings/{b['id']}/").json()["source"], "widget")
        self.post(f"bookings/{b['id']}/", {"status": "confirmed"}, method="patch")
        call_command("hostelar_tareas")
        self.assertIn("confirmada", mail.outbox[-1].subject)
        a = self.c.get(f"{self.base}bookings/{b['id']}/account/").json()
        self.assertTrue(a["whatsapp"][0]["url"].startswith("https://wa.me/5492944123456?"))

    # ------------------------------------------------------------ calendario, bloqueos y canales
    def test_calendario_y_canales(self):
        b = self.post("bookings/", {"room": self.suite["id"], "guest_name": "Ana", "check_in": day(0), "check_out": day(2)}, 201)
        cal = self.c.get(f"{self.base}calendar/?from={day(-1)}&days=10").json()
        self.assertEqual(len(cal["units"]), 7)
        self.assertEqual(len(cal["units"][0]["prices"]), 10)
        self.assertEqual(cal["bookings"][0]["guest"], "Ana")
        self.post("blocks/", {"room": self.suite["id"], "start": day(5), "end": day(7), "reason": "Pintura"}, 201)
        self.post(f"bookings/{b['id']}/", {"check_in": day(4), "check_out": day(6)}, 400, "patch")
        self.post(f"bookings/{b['id']}/", {"check_in": day(3), "check_out": day(5)}, method="patch")
        with mock.patch.object(ical, "check_url"), mock.patch.object(ical, "fetch", side_effect=lambda u: text):
            text = self.ics(("a1", 10, 12, "Reserved"), ("a2", 4, 6, "Reserved"))
            f = self.post("feeds/", {"name": "Airbnb", "room": self.suite["id"], "url": "https://airbnb.com/x.ics"}, 201)
            self.assertEqual((f["nights"], f["last_error"]), (2, ""))
            self.assertEqual(self.c.get(self.base + "dashboard/").json()["conflicts"], 1)
            self.ask(400, check_in=day(10), check_out=day(11))
            text = self.ics(("a1", 10, 12, "Reserved"))
            self.assertEqual(self.post(f"feeds/{f['id']}/sync/")["nights"], 1)
        with mock.patch.object(ical, "fetch", side_effect=ical.FeedError("El canal no responde.")):
            self.assertEqual(self.post(f"feeds/{f['id']}/sync/")["nights"], 1)  # si falla no libera fechas vendidas
        out = self.pub.get(f["export_url"].replace("https://hostelar.test", "")).content.decode()
        self.assertEqual(out.count("BEGIN:VEVENT"), 2)  # la reserva y el bloqueo propio, no lo que vino de Airbnb
        self.assertNotIn("Ana", out)
        self.post("feeds/", {"name": "Booking", "room": self.dorm["id"]}, 400)  # compartida: falta la cama
        self.post("feeds/", {"name": "Malo", "room": self.suite["id"], "url": "https://127.0.0.1/x.ics"}, 400)

    @staticmethod
    def ics(*events):
        f = lambda n: (D + timedelta(days=n)).strftime("%Y%m%d")
        return "BEGIN:VCALENDAR\n" + "".join(f"BEGIN:VEVENT\nUID:{u}\nDTSTART;VALUE=DATE:{f(a)}\nDTEND;VALUE=DATE:{f(b)}\nSUMMARY:{s}\nEND:VEVENT\n"
                                              for u, a, b, s in events) + "END:VCALENDAR"

    # ------------------------------------------------------------ equipo y limpieza
    def test_limpieza_y_equipo(self):
        u = self.post("team/", {"email": "lu@b.com", "name": "Lu", "role": "cleaning"}, 201)
        self.assertIn("http", u["link"])
        self.post(f"team/{self.c.get(self.base + 'team/').json()[0]['id']}/", {}, 400, "delete")  # no se queda sin dueño
        from accounts.models import User
        lu = User.objects.get(username="lu@b.com")
        lu.set_password("clave1234")
        lu.save()
        c2 = APIClient()
        self.login(c2, "lu@b.com")
        for path in ("bookings/", "cash/", "dashboard/", "collect/", "team/", "calendar/"):
            self.assertEqual(c2.get(self.base + path).status_code, 403, path)
        self.assertNotIn("wifi_password", c2.get(self.base + "settings/").json())
        today = timezone.localdate()
        b = self.post("bookings/", {"room": self.suite["id"], "guest_name": "Ana", "check_in": (today - timedelta(days=2)).isoformat(),
                                    "check_out": today.isoformat(), "status": "checked_in"}, 201)
        self.assertTrue(next(x for x in c2.get(self.base + "housekeeping/").json()["units"] if x["bed"] is None)["leaves"])
        self.post(f"bookings/{b['id']}/", {"status": "checked_out"}, method="patch")
        t = c2.get(self.base + "tasks/").json()[0]
        self.assertEqual(t["kind"], "clean")
        r = c2.patch(f"{self.base}tasks/{t['id']}/", {"status": "done", "title": "otra cosa"}, format="json").json()
        self.assertEqual((r["done_by"], r["title"]), ("Lu", t["title"]))
        self.assertEqual(self.c.get(f"{self.base}rooms/{self.suite['id']}/").json()["clean_status"], "clean")
        # un arreglo con bloqueo saca la habitación de la venta y al terminar la devuelve
        t = self.post("tasks/", {"kind": "repair", "room": self.suite["id"], "title": "Canilla", "due": day(0), "block_until": day(3), "assignee_id": lu.pk}, 201)
        self.assertEqual(t["assignee_name"], "Lu")
        self.ask(400)
        c2.patch(f"{self.base}tasks/{t['id']}/", {"status": "done"}, format="json")
        self.ask()

    # ------------------------------------------------------------ cuenta, caja y factura
    def test_cuenta_caja_factura(self):
        b = self.post("bookings/", {"room": self.suite["id"], "guest_name": "Ana", "check_in": day(0), "check_out": day(1)}, 201)
        acc = f"bookings/{b['id']}/"
        lav = next(s for s in self.c.get(self.base + "services/").json() if s["name"] == "Lavandería")
        a = self.post(acc + "charges/", {"service": lav["id"], "quantity": 2}, 201)
        self.assertEqual(Decimal(a["total"]), 80000)
        self.post(acc + "payments/", {"amount": 30000, "method": "cash"}, 409)  # sin caja abierta
        self.post("cash/", {"action": "open", "amount": 10000})
        self.post("cash/", {"action": "open", "amount": 1}, 409)
        self.post(acc + "payments/", {"amount": 30000, "method": "cash"}, 201)
        a = self.post(acc + "payments/", {"amount": 50000, "method": "card"}, 201)
        self.assertEqual(Decimal(a["balance"]), 0)
        self.post(acc + "payments/", {"amount": -90000, "method": "card"}, 400)
        self.post("cash/", {"action": "move", "amount": -5000, "concept": "Lavandina"})
        c = self.c.get(self.base + "cash/").json()["open"]
        self.assertEqual(Decimal(c["expected"]), 35000)
        self.assertEqual(len(c["rows"]), 3)
        c = self.post("cash/", {"action": "close", "amount": 34000})
        self.assertIsNone(c["open"])
        self.assertEqual((Decimal(c["closed"][0]["expected"]), Decimal(c["closed"][0]["counted"])), (35000, 34000))
        self.post(acc + f"payments/{a['payments'][0]['id']}/", {"status": "void"}, 400, "patch")  # caja cerrada
        self.assertEqual(self.c.delete(self.base + acc).status_code, 409)  # con pagos no se borra

        def fact(method, url, token=None, body=None):
            if url.endswith("vincular/"):
                return 201, {"token": "t", "base_url": "https://facturar.test/api/v1/", "empresa": {"nombre": "Casa Sur SRL", "cuit": "30111111118"}}
            if url.endswith("estado/"):
                return 200, {"puntos_venta": [{"numero": 3}], "listo_para_facturar": True, "faltantes": []}
            sent.append(body)
            return 201, {"id": 50 + len(sent), "estado": "autorizado", "cae": "123", "numero_completo": "0003-00000001", "tipo_nombre": "Factura B",
                         "total": body["total"]}
        sent = []
        self.post(acc + "invoice/", {}, 400)
        with mock.patch("inventory.facturar._http", side_effect=fact):
            self.assertEqual(self.post("collect/facturar/", {"code": "ABCD-EFGH"})["facturar"]["point"], 3)
            for _ in range(2):
                a = self.post(acc + "invoice/", {"receiver": {"documento": "", "condicion_iva": "CF"}})
            self.assertEqual(len(sent), 1)
            self.assertEqual([i["precio_unitario"] for i in sent[0]["items"]], ["68000.00", "6000.00"])
            self.assertEqual(sent[0]["total"], "80000.00")
            self.post(acc + "charges/", {"description": "Agua", "unit_price": 100}, 400)
            self.post(acc, {"check_out": day(3)}, 400, "patch")
            a = self.post(f"invoices/{a['invoice']['id']}/")
            self.assertEqual([i["kind"] for i in a["invoices"]], ["F", "NC"])
            self.post(acc + "charges/", {"description": "Agua", "unit_price": 100}, 201)

    # ------------------------------------------------------------ portal y reseñas
    def test_portal_y_resenas(self):
        self.post("settings/", {"wifi_name": "CasaSur", "wifi_password": "mate2026", "cancel_days": 2}, method="patch")
        b = self.ask()
        token = b["portal"].split("/")[-1]
        self.portal("x" * 32, 404)
        self.assertIsNone(self.portal(token)["stay"])
        self.assertNotIn("mate2026", self.pub.get(f"/api/directory/{self.slug}/").content.decode())
        self.post(f"bookings/{b['id']}/", {"status": "confirmed"}, method="patch")
        p = self.portal(token)
        self.assertEqual(p["stay"]["wifi_password"], "mate2026")
        lav = next(s for s in p["services"] if s["name"] == "Lavandería")
        p = self.portal(token, action="service", service=lav["id"], quantity=2)
        r = self.c.get(self.base + "requests/").json()[0]
        self.post(f"requests/{r['id']}/answer/", {"accept": True, "reply": "En una hora"})
        self.post(f"requests/{r['id']}/answer/", {"accept": True}, 409)
        self.assertEqual(Decimal(self.portal(token)["account"]["charges"]), 12000)
        ci = self.portal(token, action="checkin")
        self.assertEqual(self.pub.get(f"/api/directory/{self.slug}/checkin/{ci['token']}/").status_code, 200)
        self.portal(token, 409, action="review", rating=5)  # todavía no se alojó
        with schema_context(self.h.schema_name):
            t = timezone.localdate()
            Booking.objects.filter(pk=b["id"]).update(check_in=t - timedelta(days=2), check_out=t, status="checked_in")
        self.post(f"bookings/{b['id']}/", {"status": "checked_out"}, method="patch")
        self.portal(token, 400, action="review", rating=9)
        p = self.portal(token, action="review", rating=4, text="Muy lindo")
        self.assertEqual(p["review"]["rating"], 4)
        self.portal(token, 409, action="review", rating=1)
        rid = self.c.get(self.base + "reviews/").json()[0]["id"]
        self.post(f"reviews/{rid}/reply/", {"reply": "¡Gracias!"})
        self.assertEqual(self.c.delete(f"{self.base}reviews/{rid}/").status_code, 405)
        d = self.pub.get(f"/api/directory/{self.slug}/").json()
        self.assertEqual((float(d["rating"]), d["reviews_count"], d["reviews"][0]["author"]), (4.0, 1, "Ana P."))
        self.assertEqual(d["reviews"][0]["reply"], "¡Gracias!")

    def test_cancelar_desde_el_portal(self):
        self.post("settings/", {"cancel_days": 5}, method="patch")
        b = self.ask()
        self.post(f"bookings/{b['id']}/", {"status": "confirmed"}, method="patch")
        token = b["portal"].split("/")[-1]
        self.assertTrue(self.portal(token)["can_cancel"])
        self.assertEqual(self.portal(token, action="cancel")["booking"]["status"], "cancelled")
        self.portal(token, 409, action="cancel")
        self.ask()  # el lugar volvió a estar libre

    def test_descuentos_cerca(self):
        self.post("settings/", {"city": "Bariloche"}, method="patch")
        b = self.ask()
        self.post(f"bookings/{b['id']}/", {"status": "confirmed"}, method="patch")
        with override_settings(VIAJECITOS_URL="https://v.test", VIAJAR_API_KEY="k"), mock.patch("inventory.portal.requests.get") as g:
            g.return_value.ok = True
            g.return_value.json.return_value = {"promos": [{"titulo": "2x1"}], "comercios": [], "url": "https://v.test/ciudad/bariloche"}
            self.assertEqual(self.portal(b["portal"].split("/")[-1])["nearby"]["promos"][0]["titulo"], "2x1")


class RedSegura(TransactionTestCase):
    def test_solo_sitios_publicos(self):
        for url in ("http://a.com/x", "https://10.0.0.1/x", "https://169.254.169.254/x", "https://a.com:8080/x", "file:///etc/passwd"):
            with self.assertRaises(ical.FeedError):
                ical.check_url(url)
