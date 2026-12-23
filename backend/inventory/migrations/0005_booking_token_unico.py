from django.db import migrations, models

import inventory.models


class Migration(migrations.Migration):
    dependencies = [("inventory", "0004_booking_token")]
    operations = [migrations.AlterField("booking", "token", models.CharField(default=inventory.models.new_token, editable=False, max_length=48, unique=True))]
