import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
for _env_file in (BASE_DIR / ".env", BASE_DIR.parent / ".env"):
    if _env_file.is_file():
        for _line in _env_file.read_text(encoding="utf-8").splitlines():
            _line = _line.strip()
            if _line and not _line.startswith("#") and "=" in _line:
                _k, _v = _line.split("=", 1)
                os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))
        break
env = os.environ.get

SECRET_KEY = env("DJANGO_SECRET_KEY", "dev-insecure-cambiar-en-produccion")
DEBUG = env("DJANGO_DEBUG", "1") == "1"
ALLOWED_HOSTS = env("DJANGO_ALLOWED_HOSTS", "*").split(",")
CSRF_TRUSTED_ORIGINS = [o for o in env("CSRF_TRUSTED_ORIGINS", "").split(",") if o]
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

SHARED_APPS = [
    "django_tenants",
    "tenants",
    "accounts",
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "django.contrib.admin",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "corsheaders",
    "ads",
    "corex_agent",
]
TENANT_APPS = ["django.contrib.contenttypes", "inventory"]
INSTALLED_APPS = list(SHARED_APPS) + [a for a in TENANT_APPS if a not in SHARED_APPS]

TENANT_MODEL = "tenants.Hotel"
TENANT_DOMAIN_MODEL = "tenants.Domain"
PUBLIC_SCHEMA_URLCONF = "hostelar.urls_public"
ROOT_URLCONF = "hostelar.urls"
AUTH_USER_MODEL = "accounts.User"

MIDDLEWARE = [
    "hostelar.middleware.HotelMiddleware",
    "corex_agent.middleware.TenantSuspendidoMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
]

TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "DIRS": [], "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]

DATABASES = {"default": {
    "ENGINE": "django_tenants.postgresql_backend",
    "NAME": env("POSTGRES_DB", "hostelar"),
    "USER": env("POSTGRES_USER", "hostelar"),
    "PASSWORD": env("POSTGRES_PASSWORD", "hostelar"),
    "HOST": env("POSTGRES_HOST", "localhost"),
    "PORT": env("POSTGRES_PORT", "5432"),
}}
DATABASE_ROUTERS = ["django_tenants.routers.TenantSyncRouter"]

LANGUAGE_CODE = "es-ar"
TIME_ZONE = "America/Argentina/Buenos_Aires"
USE_I18N = True
USE_TZ = True
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(env("MEDIA_ROOT", str(BASE_DIR / "media")))
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CORS_ALLOW_ALL_ORIGINS = env("CORS_ALLOW_ALL", "1") == "1"
# Ecosistema ViajAR (Rumbo y Viajecitos): docs/VIAJAR.md
HOSTELAR_PUBLIC_URL = env("HOSTELAR_PUBLIC_URL", "")  # p. ej. https://hostelar.corexit.tech (links absolutos)
VIAJAR_TOKEN = env("VIAJAR_TOKEN", "")  # token compartido para POST /api/viajar/v1/eventos/

# Promos de comercios cercanos en el portal del huésped (Viajecitos, docs/VIAJAR.md)
VIAJECITOS_URL = env("VIAJECITOS_URL", "").rstrip("/")
VIAJAR_API_KEY = env("VIAJAR_API_KEY", "")

# Cobros y facturación (docs/OPERACION.md). Sin CLAVE_CIFRADO no se guardan credenciales de los hoteles.
CLAVE_CIFRADO = env("CLAVE_CIFRADO", "")
MP_API = env("MP_API", "https://api.mercadopago.com")
FACTURAR_URL = env("FACTURAR_URL", "https://facturar.corexit.tech").rstrip("/")

# Correo saliente: sin EMAIL_HOST se imprime en el log
from hostelar.correo_config import configuracion as _correo  # noqa: E402

globals().update(_correo(lambda k, d="": env(k, d), lambda k, d=False: env(k, "1" if d else "0").lower() in ("1", "true", "si"),
                         "Hostelar", "no-reply@corexit.tech", "hostelar.correo_saliente"))

# CoreX Hub: docs/HUB.md y docs/API_SAAS.md del repo CoreXit
COREX_AGENT_TOKEN = env("COREX_AGENT_TOKEN", "")
COREX_HUB_URL = env("COREX_HUB_URL", "")
COREX_HUB_INGEST_TOKEN = env("COREX_HUB_INGEST_TOKEN", "")
COREX_SERVICIO = "hostelar"
# Opiniones de los usuarios → Hub (corex_opiniones.py)
COREX_OPINIONES_IDENTIDAD = "tenants.corex.opinante"
COREX_VERSION = "1.1"
COREX_TENANT_NAME_FIELD = "name"
COREX_TENANT_FACTORY = "tenants.corex.crear_tenant"
COREX_ADMIN_FACTORY = "tenants.corex.crear_admin"
COREX_ON_ESTADO = "tenants.corex.cambiar_estado"
COREX_METRICS_COLLECTOR = "tenants.corex.recolectar"

CORS_ALLOW_HEADERS = ["accept", "authorization", "content-type", "x-api-key", "x-requested-with"]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.AnonRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"anon": env("THROTTLE_ANON", "600/min")},
    "DEFAULT_PAGINATION_CLASS": None,
}
SIMPLE_JWT = {"ACCESS_TOKEN_LIFETIME": timedelta(hours=8), "REFRESH_TOKEN_LIFETIME": timedelta(days=14)}

# Paths reservados que no pueden ser slug de hotel
RESERVED_SLUGS = {"www", "api", "admin", "app", "public", "static", "h", "hotel", "hoteles", "login", "registro", "demo"}
