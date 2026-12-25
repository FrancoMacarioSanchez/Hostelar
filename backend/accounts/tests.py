"""Opiniones de los usuarios → Hub (corex_opiniones.py): quién opina."""
from unittest import mock

from django.test import TransactionTestCase
from rest_framework.test import APIClient

from tenants.models import Hotel

PREGUNTA = {"pregunta": {"clave": "general", "texto": "¿Qué tal?", "app": "Hostelar"}}


class OpinionesTests(TransactionTestCase):
    def tearDown(self):
        for h in Hotel.objects.all():
            h.delete(force_drop=True)

    def test_opina_el_equipo_del_hotel_y_nadie_mas(self):
        c = APIClient()
        c.post("/api/signup/", {"hotel_name": "Casa Sur", "email": "a@b.com", "password": "clave1234"}, format="json")
        tok = c.post("/api/auth/login/", {"username": "a@b.com", "password": "clave1234"}, format="json").json()
        with mock.patch("corex_opiniones._hub", return_value=(200, PREGUNTA)) as hub:
            self.assertEqual(c.get("/api/opiniones/?minutos=40").status_code, 401)
            hub.assert_not_called()
            c.credentials(HTTP_AUTHORIZATION="Bearer " + tok["access"])
            self.assertEqual(c.get("/api/opiniones/?minutos=40").json(), PREGUNTA)
            r = c.post("/api/opiniones/", {"puntaje": 5, "referencia": "r1", "tenant": "ajeno"}, format="json")
        self.assertEqual(r.status_code, 201)
        d = hub.call_args.args[1]
        self.assertEqual((d["usuario"], d["rol"], d["tenant"], d["tenant_nombre"], d["puntaje"]),
                         ("a@b.com", "Dueño", Hotel.objects.get().schema_name, "Casa Sur", 5))
