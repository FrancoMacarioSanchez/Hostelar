from django.db import migrations

import inventory.models


def fill(apps, schema_editor):
    """Cada reserva que ya existía recibe su propio link de portal."""
    Booking = apps.get_model("inventory", "Booking")
    for pk in Booking.objects.filter(token=None).values_list("pk", flat=True).iterator():
        Booking.objects.filter(pk=pk).update(token=inventory.models.new_token())


class Migration(migrations.Migration):
    dependencies = [("inventory", "0003_operacion")]
    operations = [migrations.RunPython(fill, migrations.RunPython.noop)]
