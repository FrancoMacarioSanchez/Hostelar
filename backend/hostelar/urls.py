"""URLs del hotel (se montan bajo /api/h/<slug>/ ; el middleware reescribe a /api/...)."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from ads import views as ads_views
from inventory import ops, views
from tenants.views import settings_view

r = DefaultRouter()
for name, vs in [("amenities", views.AmenityViewSet), ("rooms", views.RoomViewSet), ("beds", views.BedViewSet),
                 ("services", views.ServiceViewSet), ("memberships", views.MembershipPlanViewSet),
                 ("members", views.MemberViewSet), ("guests", views.GuestViewSet), ("checkins", views.CheckinRequestViewSet), ("bookings", views.BookingViewSet), ("api-keys", views.ApiKeyViewSet),
                 ("rates", ops.RateRuleViewSet), ("blocks", ops.BlockViewSet), ("feeds", ops.CalendarFeedViewSet), ("tasks", ops.TaskViewSet),
                 ("requests", ops.ServiceRequestViewSet), ("reviews", ops.ReviewViewSet)]:
    r.register(name, vs, basename=name)

urlpatterns = [
    path("api/dashboard/", views.dashboard),
    path("api/settings/", settings_view),
    path("api/metrics/", views.metrics),
    path("api/uploads/", views.upload),
    path("api/calendar/", ops.calendar),
    path("api/housekeeping/", ops.housekeeping),
    path("api/bookings/<int:pk>/account/", ops.booking_account),
    path("api/bookings/<int:pk>/charges/", ops.add_charge),
    path("api/bookings/<int:pk>/charges/<int:charge>/", ops.delete_charge),
    path("api/bookings/<int:pk>/payments/", ops.add_payment),
    path("api/bookings/<int:pk>/payments/<int:payment>/", ops.edit_payment),
    path("api/bookings/<int:pk>/invoice/", ops.invoice_booking),
    path("api/bookings/<int:pk>/resend/", ops.resend),
    path("api/invoices/<int:pk>/", ops.invoice_detail),
    path("api/cash/", ops.cash),
    path("api/cash/<int:pk>/", ops.cash_detail),
    path("api/collect/", ops.collect),
    path("api/collect/mercadopago/", ops.collect_mp),
    path("api/collect/facturar/", ops.collect_facturar),
    path("api/team/", ops.team),
    path("api/team/<int:pk>/", ops.team_member),
    path("api/ads/", ads_views.panel),
    path("api/ads/request/", ads_views.request_plan),
    path("api/ads/campaigns/<int:pk>/", ads_views.campaign),
    path("api/ads/metrics/", ads_views.metrics),
    path("api/public/hotel/", views.PublicHotelView.as_view()),
    path("api/public/availability/", views.PublicAvailabilityView.as_view()),
    path("api/", include(r.urls)),
]
