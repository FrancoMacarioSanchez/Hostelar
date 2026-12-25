from django.conf import settings
from django.contrib import admin
from django.urls import include, re_path
from django.views.static import serve
from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from accounts.views import LoginView, me, opiniones, set_password
from ads import views as ads_views
from inventory import portal
from tenants import views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", views.health),
    path("api/signup/", views.signup),
    path("api/auth/login/", LoginView.as_view()),
    path("api/auth/refresh/", TokenRefreshView.as_view()),
    path("api/auth/me/", me),
    path("api/opiniones/", opiniones),
    path("api/auth/definir/", set_password),
    path("api/directory/", views.directory),
    path("api/directory/<slug:slug>/", views.directory_detail),
    path("api/directory/<slug:slug>/availability/", views.directory_availability),
    path("api/directory/<slug:slug>/checkin/<str:token>/", views.checkin_public),
    path("api/directory/<slug:slug>/request/", views.booking_request),
    path("api/directory/<slug:slug>/estadia/<str:token>/", portal.portal),
    path("api/directory/<slug:slug>/mp/<str:token>/", portal.mp_notice),
    path("api/directory/<slug:slug>/ical/<str:token>.ics", portal.ical_export),
    path("api/directory/<slug:slug>/track/", ads_views.track),
    # Ecosistema ViajAR (Rumbo, Viajecitos): docs/VIAJAR.md
    path("api/viajar/v1/hoteles/", ads_views.viajar_hoteles),
    path("api/viajar/v1/eventos/", ads_views.viajar_eventos),
    # CoreX Hub: docs/HUB.md
    path("corex/v1/", include("corex_agent.urls")),
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
]
