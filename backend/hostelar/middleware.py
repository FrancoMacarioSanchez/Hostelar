"""Resuelve el hotel (tenant) por prefijo de ruta /api/h/<slug>/... o por dominio propio."""
import re

from django.db import connection
from django.http import Http404, JsonResponse
from django_tenants.middleware.main import TenantMainMiddleware
from django_tenants.utils import get_public_schema_name

from tenants.models import Domain, Hotel

HOTEL_PATH = re.compile(r"^/api/h/(?P<slug>[a-z0-9-]+)(?P<rest>/.*)?$")


class HotelMiddleware(TenantMainMiddleware):
    def process_request(self, request):
        connection.set_schema_to_public()
        tenant = None
        m = HOTEL_PATH.match(request.path_info)
        if m:
            tenant = Hotel.objects.filter(slug=m["slug"]).first()
            if not tenant:
                return JsonResponse({"detail": "Hotel inexistente."}, status=404)
            rest = m["rest"] or "/"
            request.path_info = "/api" + rest
        else:
            host = self.hostname_from_request(request)
            dom = Domain.objects.select_related("tenant").filter(domain=host).first()
            if dom and dom.tenant.schema_name != get_public_schema_name():
                tenant = dom.tenant
        if tenant is None:
            tenant = Hotel(schema_name=get_public_schema_name(), slug="_public", name="Hostelar")
        tenant.domain_url = request.get_host()
        request.tenant = tenant
        connection.set_tenant(tenant)
        self.setup_url_routing(request)
