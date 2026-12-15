from django.contrib import admin

from .models import AdCampaign, AdPlan, AdStat


@admin.register(AdPlan)
class AdPlanAdmin(admin.ModelAdmin):
    list_display = ["name", "code", "price", "priority", "max_cities", "is_active"]


@admin.register(AdCampaign)
class AdCampaignAdmin(admin.ModelAdmin):
    list_display = ["hotel", "plan", "status", "starts_on", "ends_on", "created_at"]
    list_filter = ["status", "plan"]


@admin.register(AdStat)
class AdStatAdmin(admin.ModelAdmin):
    list_display = ["hotel", "date", "kind", "origin", "city", "sponsored", "count"]
    list_filter = ["kind", "origin", "sponsored"]
