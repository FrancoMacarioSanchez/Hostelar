from datetime import date, timedelta

from django.test import TransactionTestCase, override_settings
from rest_framework.test import APIClient

from ads.models import AdCampaign, AdPlan, AdStat
from tenants.models import Hotel

TOKEN = "tok-viajar"
HUB = "tok-hub"


@override_settings(VIAJAR_TOKEN=TOKEN, COREX_AGENT_TOKEN=HUB, HOSTELAR_PUBLIC_URL="https://hostelar.test")
class PublicidadTest(TransactionTestCase):
    def setUp(self):
        import importlib
        for p in importlib.import_module("ads.migrations.0002_planes_iniciales").PLANES:
            AdPlan.objects.update_or_create(code=p["code"], defaults=p)

    def tearDown(self):
        from django.db import connection
        connection.set_schema_to_public()
        for h in Hotel.objects.all():
            h.delete(force_drop=True)

    def _alta(self, c, nombre, email, ciudad):
        r = c.post("/api/signup/", {"hotel_name": nombre, "email": email, "password": "clave1234", "demo": True, "city": ciudad}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()["slug"]

    def _login(self, email):
        c = APIClient()
        tok = c.post("/api/auth/login/", {"username": email, "password": "clave1234"}, format="json").json()
        c.credentials(HTTP_AUTHORIZATION="Bearer " + tok["access"])
        return c

    def test_flujo_publicidad(self):
        pub = APIClient()
        a = self._alta(pub, "Sur Hostel", "a@a.com", "San Carlos de Bariloche")
        b = self._alta(pub, "Lago Hotel", "b@b.com", "Bariloche")
        self._alta(pub, "Salta Linda", "c@c.com", "Salta")
        self.assertEqual(AdPlan.objects.count(), 3)

        # Búsqueda orgánica: sin tildes ni mayúsculas, coincidencia parcial
        r = pub.get("/api/viajar/v1/hoteles/?ciudad=BARILOCHÉ&origen=rumbo")
        self.assertEqual(r.status_code, 200, r.content)
        ids = [x["id"] for x in r.json()["resultados"]]
        self.assertEqual(sorted(ids), sorted([a, b]))
        self.assertFalse(any(x["patrocinado"] for x in r.json()["resultados"]))
        self.assertTrue(r.json()["resultados"][0]["url"].startswith("https://hostelar.test/hotel/"))
        self.assertIsNotNone(r.json()["resultados"][0]["precio_desde"])

        # El hotel A pide el plan Destacado desde el panel
        ca = self._login("a@a.com")
        panel = ca.get(f"/api/h/{a}/ads/").json()
        self.assertEqual([p["code"] for p in panel["plans"]], ["visible", "destacado", "premium"])
        r = ca.post(f"/api/h/{a}/ads/request/", {"plan": "destacado", "cities": ["Bariloche", "Villa La Angostura", "X"]}, format="json")
        self.assertEqual(r.status_code, 400)  # máximo 2 ciudades
        r = ca.post(f"/api/h/{a}/ads/request/", {"plan": "destacado", "cities": ["Bariloche"], "promo_text": "10% off con Rumbo"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        camp = r.json()["id"]
        self.assertEqual(r.json()["status"], "solicitada")
        self.assertEqual(ca.post(f"/api/h/{a}/ads/request/", {"plan": "visible"}, format="json").status_code, 409)
        # Todavía no está activa: no aparece patrocinado
        r = pub.get("/api/viajar/v1/hoteles/?ciudad=bariloche&origen=rumbo")
        self.assertFalse(any(x["patrocinado"] for x in r.json()["resultados"]))

        # El Hub la cobra y la activa
        hub = APIClient()
        hub.credentials(HTTP_AUTHORIZATION="Bearer " + HUB)
        schema = Hotel.objects.get(slug=a).schema_name
        self.assertEqual(APIClient().post(f"/corex/v1/tenants/{schema}/publicidad/", {}, format="json").status_code, 401)
        self.assertEqual(len(hub.get("/corex/v1/publicidad/campanias/?estado=solicitada").json()["campanias"]), 1)
        r = hub.post(f"/corex/v1/tenants/{schema}/publicidad/", {"accion": "activar", "campania": camp, "referencia_hub": "C-1"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["campania"]["ends_on"], str(date.today() + timedelta(days=29)))

        # Ahora A sale primero y patrocinado en Rumbo, con su promoción
        r = pub.get("/api/viajar/v1/hoteles/?ciudad=Bariloche&origen=rumbo&desde=2027-03-01&hasta=2027-03-03&huespedes=2")
        res = r.json()["resultados"]
        self.assertEqual(res[0]["id"], a)
        self.assertTrue(res[0]["patrocinado"])
        self.assertEqual(res[0]["promocion"], "10% off con Rumbo")
        self.assertTrue(res[0]["disponible"])
        self.assertFalse(res[1]["patrocinado"])
        # Plus de Rumbo: sin patrocinados
        r = pub.get("/api/viajar/v1/hoteles/?ciudad=Bariloche&origen=rumbo&patrocinados=0")
        self.assertFalse(any(x["patrocinado"] for x in r.json()["resultados"]))
        # Viajecitos también lo ve (el plan incluye ese canal); contar=0 no suma impresión
        antes = AdStat.objects.filter(hotel__slug=a, kind="impresion").count()
        r = pub.get("/api/viajar/v1/hoteles/?ciudad=Bariloche&origen=viajecitos&contar=0")
        self.assertTrue(r.json()["resultados"][0]["patrocinado"])
        self.assertEqual(AdStat.objects.filter(hotel__slug=a, kind="impresion").count(), antes)

        # Eventos de Rumbo: token obligatorio e idempotencia
        imp = res[0]["impresion"]
        ev = {"origen": "rumbo", "eventos": [{"tipo": "vista", "hotel_id": a, "impresion": imp, "ref": "viaje1"},
                                             {"tipo": "clic", "hotel_id": a, "impresion": imp, "ref": "viaje1"},
                                             {"tipo": "otro", "hotel_id": a}]}
        self.assertEqual(pub.post("/api/viajar/v1/eventos/", ev, format="json").status_code, 401)
        ext = APIClient()
        ext.credentials(HTTP_AUTHORIZATION="Bearer " + TOKEN)
        r = ext.post("/api/viajar/v1/eventos/", ev, format="json")
        self.assertEqual(r.status_code, 202)
        self.assertEqual((r.json()["aceptados"], r.json()["duplicados"], len(r.json()["rechazados"])), (2, 0, 1))
        r = ext.post("/api/viajar/v1/eventos/", ev, format="json")
        self.assertEqual((r.json()["aceptados"], r.json()["duplicados"]), (0, 2))

        # Pedido de reserva desde la ficha pública, atribuido a Rumbo
        rooms = pub.get(f"/api/directory/{a}/").json()["rooms"]
        priv = next(x for x in rooms if x["kind"] == "private")
        r = pub.post(f"/api/directory/{a}/request/", {"room": priv["id"], "check_in": "2027-03-01", "check_out": "2027-03-03",
                                                      "guest_name": "Lucía", "guest_email": "l@x.com", "imp": imp}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["total"], "136000.00")
        bk = ca.get(f"/api/h/{a}/bookings/").json()[0]
        self.assertEqual((bk["status"], bk["source"]), ("pending", "rumbo"))
        # La habitación ya no está libre esas fechas
        r = pub.post(f"/api/directory/{a}/request/", {"room": priv["id"], "check_in": "2027-03-02", "check_out": "2027-03-04",
                                                      "guest_name": "Otro", "guest_email": "o@x.com"}, format="json")
        self.assertEqual(r.status_code, 400)

        # Métricas del hotel
        m = ca.get(f"/api/h/{a}/ads/metrics/").json()
        self.assertGreaterEqual(m["totals"]["impresion"], 2)
        self.assertEqual((m["totals"]["vista"], m["totals"]["clic"], m["totals"]["reserva"]), (1, 1, 1))
        self.assertEqual(m["sponsored"]["reserva"], 1)
        self.assertIn("rumbo", [o["origin"] for o in m["by_origin"]])
        self.assertEqual(len(m["series"]), 30)
        # Otro hotel no ve las métricas de A
        cb = self._login("b@b.com")
        self.assertEqual(cb.get(f"/api/h/{a}/ads/metrics/").status_code, 403)

        # Pausar desde el panel saca el patrocinio; reanudar lo vuelve
        self.assertEqual(ca.patch(f"/api/h/{a}/ads/campaigns/{camp}/", {"action": "pause"}, format="json").json()["status"], "pausada")
        r = pub.get("/api/viajar/v1/hoteles/?ciudad=Bariloche&origen=rumbo")
        self.assertFalse(any(x["patrocinado"] for x in r.json()["resultados"]))
        ca.patch(f"/api/h/{a}/ads/campaigns/{camp}/", {"action": "resume"}, format="json")
        # Vence sola
        AdCampaign.objects.filter(pk=camp).update(ends_on=date.today() - timedelta(days=1))
        from django.core.management import call_command
        from io import StringIO
        call_command("publicidad_diaria", stdout=StringIO())
        self.assertEqual(AdCampaign.objects.get(pk=camp).status, "vencida")

    def test_hub(self):
        hub = APIClient()
        hub.credentials(HTTP_AUTHORIZATION="Bearer " + HUB)
        self.assertEqual(hub.get("/corex/v1/health/").json()["servicio"], "hostelar")
        r = hub.post("/corex/v1/tenants/", {"schema_name": "hlcasaandina", "nombre": "Casa Andina", "ciudad": "Mendoza",
                                            "admin": {"email": "duenio@casa.com", "nombre": "Ana"}}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        link = r.json()["link_definir_contrasena"]
        self.assertIn("/definir/", link)
        h = Hotel.objects.get(schema_name="hlcasaandina")
        self.assertEqual((h.slug, h.city_key), ("casa-andina", "mendoza"))
        uid, token = link.rstrip("/").split("/")[-2:]
        c = APIClient()
        self.assertEqual(c.post("/api/auth/definir/", {"uid": uid, "token": "x", "password": "nueva12345"}, format="json").status_code, 400)
        self.assertEqual(c.post("/api/auth/definir/", {"uid": uid, "token": token, "password": "nueva12345"}, format="json").status_code, 200)
        self.assertEqual(c.post("/api/auth/login/", {"username": "duenio@casa.com", "password": "nueva12345"}, format="json").status_code, 200)
        # Planes: el Hub actualiza precios
        r = hub.post("/corex/v1/publicidad/planes/", {"planes": [{"code": "visible", "price": 12000}]}, format="json")
        self.assertEqual(next(p for p in r.json()["planes"] if p["code"] == "visible")["price"], "12000.00")
        # Crear y activar directo desde el Hub
        r = hub.post("/corex/v1/tenants/hlcasaandina/publicidad/", {"accion": "crear", "plan": "premium", "dias": 90}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["campania"]["cities"], ["Mendoza"])
        self.assertTrue(r.json()["campania"]["running"])
        # Métricas para el Hub
        r = hub.get(f"/corex/v1/tenants/hlcasaandina/metricas/?desde={date.today()}&hasta={date.today()}")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["series"][0]["metricas"]["pub_campania_activa"], 1)
        # Suspender despublica y bloquea el panel
        hub.post("/corex/v1/tenants/hlcasaandina/suspender/", {"motivo": "falta de pago"}, format="json")
        self.assertFalse(Hotel.objects.get(pk=h.pk).is_published)
        self.assertEqual(APIClient().get("/api/h/casa-andina/rooms/").status_code, 402)
