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

## Ronda 2 (2026-12-08)
- Fotos: subida de logo, portada y galería del hotel y de cada habitación (`/api/h/<slug>/uploads/`, archivos en `MEDIA_ROOT/<esquema>/`; en producción montar volumen y servir `/media/`).
- Métricas/KPIs: página Métricas (ocupación, ADR, RevPAR, ingresos, estadía, anticipación, cancelaciones, nacionalidades…).
- Huéspedes: modelo `Guest` con ficha ampliada; reservas ligadas a huésped y acompañantes.
- Ficha por QR: `CheckinRequest` con token; el huésped completa en el celular, el staff aprueba y se crea/actualiza el huésped.
- Decisión: la ficha pública nunca puede setear VIP ni notas, y requiere aceptar el tratamiento de datos. Pendiente revisar con legal el texto (Ley 25.326).
- Falta: foto del documento en la ficha, firma digital, impresión de registro de huéspedes, envío del enlace por WhatsApp/email.
