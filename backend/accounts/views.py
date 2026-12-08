from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView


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
