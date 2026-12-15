from django.urls import path

from ads import hub as ads_hub

from . import views

urlpatterns = [
    path('health/', views.health),
    path('tenants/', views.tenants),
    path('tenants/<str:schema>/', views.tenant_detalle),
    path('tenants/<str:schema>/metricas/', views.metricas),
    path('tenants/<str:schema>/suspender/', views.suspender),
    path('tenants/<str:schema>/reactivar/', views.reactivar),
    path('tenants/<str:schema>/plan/', views.plan),
    # Propios de Hostelar: publicidad ViajAR (docs/HUB.md)
    path('publicidad/planes/', ads_hub.planes),
    path('publicidad/campanias/', ads_hub.campanias),
    path('tenants/<str:schema>/publicidad/', ads_hub.publicidad),
    # Inspección de la base de solo lectura (panel dev del Hub)
    path('db/', views.db_general),
    path('db/<str:tabla>/', views.db_general_tabla),
    path('db/<str:tabla>/<str:pk>/', views.db_general_fila),
    path('tenants/<str:schema>/db/', views.db_tenant),
    path('tenants/<str:schema>/db/<str:tabla>/', views.db_tenant_tabla),
    path('tenants/<str:schema>/db/<str:tabla>/<str:pk>/', views.db_tenant_fila),
]
