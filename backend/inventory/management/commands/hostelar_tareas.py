"""Trabajo de fondo de cada hotel (cron, cada 2 minutos): libera reservas sin pagar, manda los mails, lee los calendarios
de otros canales y consulta facturas pendientes.

    python manage.py hostelar_tareas
"""
import logging

from django.core.management.base import BaseCommand
from django.db import connection
from django_tenants.utils import schema_context

from corex_agent.models import EstadoTenant
from inventory import facturar, ical, mailer, mercadopago
from tenants.models import Hotel

logger = logging.getLogger("hostelar")
LOCK = 740051


class Command(BaseCommand):
    help = "Avisos, señas vencidas, calendarios y facturas pendientes de todos los hoteles"

    def handle(self, *args, **opts):
        with connection.cursor() as c:  # si la corrida anterior sigue, esta no arranca
            c.execute("SELECT pg_try_advisory_lock(%s)", [LOCK])
            if not c.fetchone()[0]:
                self.stdout.write("Ya hay otra corrida en curso")
                return
        try:
            stopped = set(EstadoTenant.objects.filter(estado="suspendido").values_list("schema_name", flat=True))
            total = {}
            for h in Hotel.objects.exclude(schema_name="public"):
                if h.schema_name in stopped:
                    continue
                with schema_context(h.schema_name):
                    for name, fn in (("liberadas", mercadopago.release_expired), ("avisos", mailer.generate), ("mails", mailer.send_pending),
                                     ("calendarios", ical.sync_due), ("facturas", facturar.resolve_pending)):
                        try:
                            total[name] = total.get(name, 0) + fn()
                        except Exception:  # noqa: BLE001 - un hotel con problemas no frena a los demás
                            logger.exception("%s en %s", name, h.slug)
            self.stdout.write(", ".join(f"{k}: {v}" for k, v in total.items()) or "Sin hoteles")
        finally:
            with connection.cursor() as c:
                c.execute("SELECT pg_advisory_unlock(%s)", [LOCK])
