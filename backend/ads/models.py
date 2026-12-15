"""Publicidad de hoteles en el ecosistema ViajAR (Hostelar, Rumbo y Viajecitos).

Todo vive en el esquema público: los anuncios cruzan hoteles (búsqueda por ciudad) y los cobra el CoreX Hub.
"""
from datetime import date

from django.db import models

CHANNELS = [("hostelar", "Directorio de Hostelar"), ("rumbo", "Rumbo"), ("viajecitos", "Viajecitos")]
CHANNEL_CODES = [c for c, _ in CHANNELS]
ORIGINS = CHANNEL_CODES + ["otro"]
KINDS = [("impresion", "Impresión"), ("vista", "Visita a la ficha"), ("clic", "Clic"), ("reserva", "Reserva")]
KIND_CODES = [k for k, _ in KINDS]


def default_channels():
    return list(CHANNEL_CODES)


class AdPlan(models.Model):
    """Plan de publicidad. Los precios los puede actualizar el Hub (POST corex/v1/publicidad/planes/)."""
    code = models.SlugField(max_length=30, unique=True)
    name = models.CharField(max_length=60)
    description = models.CharField(max_length=200, blank=True)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="ARS")
    priority = models.PositiveSmallIntegerField(default=1, help_text="Mayor prioridad = aparece antes")
    max_cities = models.PositiveSmallIntegerField(default=1)
    channels = models.JSONField(default=default_channels)
    badge = models.CharField(max_length=30, blank=True, help_text="Etiqueta visible, p. ej. «Destacado»")
    features = models.JSONField(default=list, blank=True)
    is_active = models.BooleanField(default=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "price"]

    def __str__(self):
        return self.name


class AdCampaign(models.Model):
    """Contratación de un plan por un hotel para una o más ciudades.

    Ciclo: el hotel la pide (solicitada) → el Hub cobra y la activa (activa) → vence o se cancela.
    El hotel puede pausarla y reanudarla mientras está activa.
    """
    STATUS = [("solicitada", "Solicitada"), ("activa", "Activa"), ("pausada", "Pausada"),
              ("vencida", "Vencida"), ("cancelada", "Cancelada")]
    hotel = models.ForeignKey("tenants.Hotel", on_delete=models.CASCADE, related_name="campaigns")
    plan = models.ForeignKey(AdPlan, on_delete=models.PROTECT, related_name="campaigns")
    cities = models.JSONField(default=list, help_text="Ciudades tal como se muestran")
    city_keys = models.JSONField(default=list, editable=False)
    promo_text = models.CharField(max_length=80, blank=True, help_text="Promoción que se muestra en Rumbo y Viajecitos")
    status = models.CharField(max_length=12, choices=STATUS, default="solicitada")
    starts_on = models.DateField(null=True, blank=True)
    ends_on = models.DateField(null=True, blank=True)
    hub_ref = models.CharField(max_length=40, blank=True)
    notes = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        from tenants.models import norm_city
        self.city_keys = [k for k in (norm_city(c) for c in self.cities) if k]
        super().save(*args, **kwargs)

    def is_running(self, today=None):
        today = today or date.today()
        return (self.status == "activa" and (not self.starts_on or self.starts_on <= today)
                and (not self.ends_on or today <= self.ends_on))

    def __str__(self):
        return f"{self.hotel} · {self.plan} · {self.status}"


class AdStat(models.Model):
    """Contador diario agregado: cuántas impresiones, visitas, clics y reservas tuvo un hotel por origen y ciudad."""
    hotel = models.ForeignKey("tenants.Hotel", on_delete=models.CASCADE, related_name="ad_stats")
    date = models.DateField()
    kind = models.CharField(max_length=10, choices=KINDS)
    origin = models.CharField(max_length=12)
    city = models.CharField(max_length=80, blank=True)
    sponsored = models.BooleanField(default=False)
    count = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["hotel", "date", "kind", "origin", "city", "sponsored"], name="adstat_unico")]
        indexes = [models.Index(fields=["hotel", "date"])]


class AdEventKey(models.Model):
    """Claves de idempotencia de eventos externos (impresión, tipo, ref, día). Se purgan a los 40 días."""
    key = models.CharField(max_length=64, unique=True)
    date = models.DateField(db_index=True)
