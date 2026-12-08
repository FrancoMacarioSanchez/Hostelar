# Sesión: Hostelar inicial (2026-12-08)

## Qué se hizo
Sistema completo desde cero en rama `Claude`: backend Django + django-tenants + DRF, frontend React PWA, landing con parallax, Docker.

## Decisiones
- django-tenants (esquema por hotel), resolución por ruta `/api/h/<slug>/` (sin necesitar DNS por hotel; `Domain` queda para dominios propios).
- Usuarios en esquema público con FK al hotel; JWT.
- API pública con API key hasheada (SHA-256) + directorio abierto.
- Personalización guardada en `Hotel` (público) para que login y página pública carguen la marca sin entrar al esquema.
- Disponibilidad: habitación privada se reserva entera; compartida, por cama.

## Falta / próximos pasos
- Conexión con el CoreX Hub (alta, cobro, métricas, soporte): no implementada.
- Pagos online de reservas, calendario visual tipo Gantt, subida de imágenes (hoy URLs), emails, i18n.
- Rate limit por API key, OpenAPI/Swagger, resolución por subdominio/dominio propio en el frontend.
- Íconos PNG para la PWA (hoy SVG).
