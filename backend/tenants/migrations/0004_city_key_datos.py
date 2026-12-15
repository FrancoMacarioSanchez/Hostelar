import unicodedata

from django.db import migrations


def norm(text):
    t = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode()
    return " ".join(t.lower().split())


def completar(apps, schema_editor):
    Hotel = apps.get_model("tenants", "Hotel")
    for h in Hotel.objects.all():
        Hotel.objects.filter(pk=h.pk).update(city_key=norm(h.city))


class Migration(migrations.Migration):
    dependencies = [("tenants", "0003_hotel_city_key_hotel_lat_hotel_lon")]
    operations = [migrations.RunPython(completar, migrations.RunPython.noop)]
