import unicodedata

from django.db import models
from django_tenants.models import DomainMixin, TenantMixin

FONTS = [("inter", "Inter"), ("poppins", "Poppins"), ("playfair", "Playfair Display"), ("space", "Space Grotesk"), ("nunito", "Nunito")]
RADII = [("sharp", "Recto"), ("soft", "Suave"), ("round", "Redondeado"), ("pill", "Píldora")]
THEMES = [("system", "Sistema"), ("light", "Claro"), ("dark", "Oscuro")]
DEFAULT_MODULES = {"rooms": True, "services": True, "memberships": True, "bookings": True, "api": True}


def norm_city(text):
    """Ciudad sin tildes, en minúsculas y con espacios simples: "San Carlos de Bariloche " → "san carlos de bariloche"."""
    t = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode()
    return " ".join(t.lower().split())


def default_modules():
    return dict(DEFAULT_MODULES)


class Hotel(TenantMixin):
    """Un hotel/hostel = un esquema de PostgreSQL. Esta tabla vive en el esquema público."""
    auto_create_schema = True
    auto_drop_schema = False

    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=40, unique=True)
    kind = models.CharField(max_length=10, choices=[("hotel", "Hotel"), ("hostel", "Hostel"), ("mixed", "Mixto")], default="hostel")
    is_published = models.BooleanField(default=True)
    created_on = models.DateTimeField(auto_now_add=True)

    tagline = models.CharField(max_length=160, blank=True)
    description = models.TextField(blank=True)
    city = models.CharField(max_length=80, blank=True)
    country = models.CharField(max_length=80, blank=True, default="Argentina")
    address = models.CharField(max_length=160, blank=True)
    city_key = models.CharField(max_length=80, blank=True, db_index=True, editable=False)
    lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    lon = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    phone = models.CharField(max_length=40, blank=True)
    contact_email = models.EmailField(blank=True)
    website = models.URLField(blank=True)
    currency = models.CharField(max_length=3, default="ARS")
    stars = models.PositiveSmallIntegerField(default=0)
    gallery = models.JSONField(default=list, blank=True)
    checkin_message = models.CharField(max_length=300, blank=True, help_text="Mensaje de bienvenida en la ficha QR")

    # Personalización de marca
    primary_color = models.CharField(max_length=7, default="#6366f1")
    accent_color = models.CharField(max_length=7, default="#f59e0b")
    logo_url = models.CharField(max_length=300, blank=True)
    cover_url = models.CharField(max_length=300, blank=True)
    font = models.CharField(max_length=10, choices=FONTS, default="inter")
    radius = models.CharField(max_length=6, choices=RADII, default="round")
    default_theme = models.CharField(max_length=6, choices=THEMES, default="system")
    modules = models.JSONField(default=default_modules)

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        self.city_key = norm_city(self.city)
        super().save(*args, **kwargs)

    BRAND_FIELDS = ["primary_color", "accent_color", "logo_url", "cover_url", "font", "radius", "default_theme"]
    PROFILE_FIELDS = ["name", "kind", "tagline", "description", "city", "country", "address", "phone",
                      "contact_email", "website", "currency", "stars", "gallery", "checkin_message", "is_published", "lat", "lon"]


class Domain(DomainMixin):
    pass
