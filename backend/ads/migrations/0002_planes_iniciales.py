from decimal import Decimal

from django.db import migrations

# Precios provisorios: el Hub los actualiza con POST corex/v1/publicidad/planes/ (docs/HUB.md).
PLANES = [
    dict(code="visible", name="Visible", order=1, price=Decimal("9900"), priority=1, max_cities=1,
         channels=["hostelar", "viajecitos"], badge="Recomendado",
         description="Tu hotel arriba de los resultados de tu ciudad en Hostelar y Viajecitos.",
         features=["1 ciudad", "Arriba en el directorio de Hostelar", "Aparece en Viajecitos", "Métricas de vistas y clics"]),
    dict(code="destacado", name="Destacado", order=2, price=Decimal("19900"), priority=2, max_cities=2,
         channels=["hostelar", "viajecitos", "rumbo"], badge="Destacado",
         description="Sumá recomendaciones en los viajes de Rumbo que van a tu ciudad.",
         features=["Hasta 2 ciudades", "Todo lo de Visible", "Recomendado en viajes de Rumbo", "Promoción visible (p. ej. 10% off)"]),
    dict(code="premium", name="Premium", order=3, price=Decimal("34900"), priority=3, max_cities=5,
         channels=["hostelar", "viajecitos", "rumbo"], badge="Premium",
         description="Primer lugar en todas las apps de ViajAR y hasta 5 ciudades o destinos cercanos.",
         features=["Hasta 5 ciudades", "Primer lugar en Hostelar, Rumbo y Viajecitos", "Promoción visible", "Métricas por ciudad y origen"]),
]


def crear(apps, schema_editor):
    AdPlan = apps.get_model("ads", "AdPlan")
    for p in PLANES:
        AdPlan.objects.update_or_create(code=p["code"], defaults=p)


class Migration(migrations.Migration):
    dependencies = [("ads", "0001_initial")]
    operations = [migrations.RunPython(crear, migrations.RunPython.noop)]
