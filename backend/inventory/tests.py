from django_tenants.test.cases import TenantTestCase  # noqa: F401 (referencia)
from django.test import TransactionTestCase
from rest_framework.test import APIClient

from tenants.models import Hotel


class FlowTest(TransactionTestCase):
    def tearDown(self):
        for h in Hotel.objects.all():
            h.delete(force_drop=True)

    def test_flujo_completo(self):
        c = APIClient()
        r = c.post("/api/signup/", {"hotel_name": "Casa Sur", "email": "a@b.com", "password": "clave1234", "demo": True}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        slug = r.json()["slug"]
        tok = c.post("/api/auth/login/", {"username": "a@b.com", "password": "clave1234"}, format="json").json()
        self.assertEqual(tok["user"]["hotel"], slug)
        c.credentials(HTTP_AUTHORIZATION="Bearer " + tok["access"])
        base = f"/api/h/{slug}/"
        rooms = c.get(base + "rooms/").json()
        self.assertEqual(len(rooms), 2)
        priv = next(x for x in rooms if x["kind"] == "private")
        dorm = next(x for x in rooms if x["kind"] == "dorm")
        b = {"room": priv["id"], "guest_name": "Ana", "check_in": "2027-01-10", "check_out": "2027-01-12"}
        r = c.post(base + "bookings/", b, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["total"], "136000.00")
        self.assertEqual(c.post(base + "bookings/", b, format="json").status_code, 400)  # superposición
        self.assertEqual(c.post(base + "bookings/", {**b, "room": dorm["id"]}, format="json").status_code, 400)  # sin cama
        # disponibilidad pública: la suite ya no está libre
        av = c.get(f"/api/directory/{slug}/availability/?check_in=2027-01-11&check_out=2027-01-13").json()
        self.assertEqual([x["kind"] for x in av["results"]], ["dorm"])
        # API key
        c2 = APIClient()
        self.assertEqual(c2.get(base + "public/hotel/").status_code, 403)
        key = c.post(base + "api-keys/", {"name": "Booking"}, format="json").json()["key"]
        r = c2.get(base + "public/hotel/", HTTP_X_API_KEY=key)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["slug"], slug)
        # aislamiento: otro hotel no accede
        c.post("/api/signup/", {"hotel_name": "Otro Hotel", "email": "x@y.com", "password": "clave1234"}, format="json")
        self.assertEqual(c.get("/api/h/otro-hotel/rooms/").status_code, 403)
        # personalización
        r = c.patch(base + "settings/", {"primary_color": "#ff0000", "radius": "sharp", "modules": {"memberships": False}}, format="json")
        self.assertEqual(r.json()["brand"]["primary_color"], "#ff0000")
        self.assertNotIn("memberships", c.get(f"/api/directory/{slug}/").json())

        # --- huéspedes, ficha QR, métricas, subida de imágenes ---
        bk = c.get(base + "bookings/").json()[0]
        ci = c.post(base + "checkins/", {"booking": bk["id"]}, format="json").json()
        pub = APIClient()
        url = f"/api/directory/{slug}/checkin/{ci['token']}/"
        self.assertEqual(pub.get(url).json()["booking"]["guest_name"], "Ana")
        self.assertEqual(pub.post(url, {"first_name": "Ana"}, format="json").status_code, 400)  # sin aceptar términos
        r = pub.post(url, {"accepted_terms": True, "first_name": "Ana", "last_name": "Gómez", "doc_number": "30111222",
                           "nationality": "Argentina", "is_vip": True, "companions": [{"name": "Luis"}]}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(pub.post(url, {"accepted_terms": True, "first_name": "X"}, format="json").status_code, 409)
        self.assertEqual(c.get(base + "dashboard/").json()["pending_checkins"], 1)
        r = c.post(base + f"checkins/{ci['id']}/approve/")
        self.assertEqual(r.status_code, 200, r.content)
        g = c.get(base + "guests/?q=30111").json()
        self.assertEqual(len(g), 1)
        self.assertFalse(g[0]["is_vip"])  # el huésped no puede autoascenderse a VIP
        self.assertEqual(c.get(base + "bookings/").json()[0]["guest"], g[0]["id"])
        m = c.get(base + "metrics/?from=2027-01-01&to=2027-02-01").json()
        self.assertEqual(m["bookings"], 1)
        self.assertEqual(m["revenue"], 136000.0)
        self.assertEqual(m["occupied_nights"], 2)
        from django.core.files.uploadedfile import SimpleUploadedFile
        bad = SimpleUploadedFile("x.png", b"no soy imagen", content_type="image/png")
        self.assertEqual(c.post(base + "uploads/", {"file": bad}, format="multipart").status_code, 400)
        png = SimpleUploadedFile("x.png", b"\x89PNG\r\n\x1a\n" + b"0" * 20, content_type="image/png")
        up = c.post(base + "uploads/", {"file": png}, format="multipart")
        self.assertEqual(up.status_code, 201, up.content)
        self.assertEqual(APIClient().get(up.json()["url"]).status_code, 200)
