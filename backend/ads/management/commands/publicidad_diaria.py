"""Tarea diaria (cron): vence campañas terminadas y purga claves de idempotencia viejas.

    python manage.py publicidad_diaria
"""
from datetime import date

from django.core.management.base import BaseCommand

from ads import services
from ads.models import AdCampaign


class Command(BaseCommand):
    help = "Vence campañas de publicidad terminadas y purga claves de eventos viejas"

    def handle(self, *args, **opts):
        n = AdCampaign.objects.filter(status__in=["activa", "pausada"], ends_on__lt=date.today()).update(status="vencida")
        services.purge_keys()
        self.stdout.write(f"{n} campaña(s) vencida(s)")
