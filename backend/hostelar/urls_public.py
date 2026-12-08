from django.conf import settings
from django.contrib import admin
from django.urls import re_path
from django.views.static import serve
from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from accounts.views import LoginView, me
from tenants import views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", views.health),
    path("api/signup/", views.signup),
    path("api/auth/login/", LoginView.as_view()),
    path("api/auth/refresh/", TokenRefreshView.as_view()),
    path("api/auth/me/", me),
    path("api/directory/", views.directory),
    path("api/directory/<slug:slug>/", views.directory_detail),
    path("api/directory/<slug:slug>/availability/", views.directory_availability),
    path("api/directory/<slug:slug>/checkin/<str:token>/", views.checkin_public),
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
]
