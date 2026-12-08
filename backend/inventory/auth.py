from django.utils import timezone
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission

from .models import ApiKey


class ApiKeyAuthentication(BaseAuthentication):
    """Header `X-API-Key`. La clave pertenece al esquema del hotel de la URL."""
    def authenticate(self, request):
        raw = request.headers.get("X-API-Key")
        if not raw:
            return None
        key = ApiKey.objects.filter(key_hash=ApiKey.hash(raw), is_active=True).first()
        if not key:
            raise AuthenticationFailed("API key inválida.")
        ApiKey.objects.filter(pk=key.pk).update(last_used_at=timezone.now())
        return (None, key)


class HasApiKey(BasePermission):
    message = "Falta el header X-API-Key."

    def has_permission(self, request, view):
        return isinstance(request.auth, ApiKey)


class IsHotelStaff(BasePermission):
    """El usuario debe pertenecer al hotel resuelto por la URL."""
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.hotel_id and u.hotel_id == getattr(request.tenant, "pk", None))
