"""URLs del hotel (se montan bajo /api/h/<slug>/ ; el middleware reescribe a /api/...)."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from inventory import views
from tenants.views import settings_view

r = DefaultRouter()
for name, vs in [("amenities", views.AmenityViewSet), ("rooms", views.RoomViewSet), ("beds", views.BedViewSet),
                 ("services", views.ServiceViewSet), ("memberships", views.MembershipPlanViewSet),
                 ("members", views.MemberViewSet), ("guests", views.GuestViewSet), ("checkins", views.CheckinRequestViewSet), ("bookings", views.BookingViewSet), ("api-keys", views.ApiKeyViewSet)]:
    r.register(name, vs, basename=name)

urlpatterns = [
    path("api/dashboard/", views.dashboard),
    path("api/settings/", settings_view),
    path("api/metrics/", views.metrics),
    path("api/uploads/", views.upload),
    path("api/public/hotel/", views.PublicHotelView.as_view()),
    path("api/public/availability/", views.PublicAvailabilityView.as_view()),
    path("api/", include(r.urls)),
]
