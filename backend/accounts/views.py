from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView

import corex_opiniones


class LoginSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = user_dict(self.user)
        return data


def user_dict(u):
    return {"id": u.id, "email": u.email, "name": u.get_full_name() or u.username, "role": u.role,
            "hotel": u.hotel.slug if u.hotel_id else None}


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer


@api_view(["GET"])
def me(request):
    return Response(user_dict(request.user))


@api_view(["GET", "POST"])
def opiniones(request):
    """El panel de opiniones (corex_opiniones.py), con el token del hotel en lugar de una sesión."""
    return corex_opiniones.opiniones(request._request)


@api_view(["POST"])
@permission_classes([AllowAny])
@authentication_classes([])
def set_password(request):
    """Define la contraseña con el link que manda el Hub al dar de alta un hotel."""
    from .models import User
    d = request.data
    try:
        u = User.objects.get(pk=force_str(urlsafe_base64_decode(d.get("uid") or "")))
    except (User.DoesNotExist, ValueError, TypeError):
        u = None
    if not u or not default_token_generator.check_token(u, d.get("token") or ""):
        return Response({"detail": "El link venció o ya se usó. Pedí uno nuevo a CoreX."}, status=400)
    pw = d.get("password") or ""
    if len(pw) < 8:
        return Response({"errors": {"password": "Mínimo 8 caracteres."}}, status=400)
    u.set_password(pw)
    u.save()
    return Response({"ok": True, "email": u.email})
