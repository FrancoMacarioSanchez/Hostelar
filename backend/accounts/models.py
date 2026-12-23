from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Staff de un hotel. Vive en el esquema público; `hotel` indica a qué hotel pertenece."""
    hotel = models.ForeignKey("tenants.Hotel", null=True, blank=True, on_delete=models.CASCADE, related_name="staff")
    role = models.CharField(max_length=10, choices=[("owner", "Dueño"), ("staff", "Recepción"), ("cleaning", "Limpieza")], default="staff")
