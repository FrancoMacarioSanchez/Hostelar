# Sesión: publicidad ViajAR, métricas y conexión con el Hub (2026-12-15)

Pedido de Franco: unir Hostelar, Rumbo y Viajecitos (ecosistema ViajAR). Hostelar ofrece planes de publicidad para
que a quien busca la ciudad del hotel se le muestre, y para que los viajes de Rumbo con ese destino lo recomienden;
el hotel ve métricas («tantas personas vieron tu hotel»). Todo conectado al CoreX Hub.

## Qué se hizo
- App `ads/` (esquema público): planes (`AdPlan`), campañas por ciudad (`AdCampaign`), contadores diarios por
  tipo/origen/ciudad (`AdStat`) e idempotencia de eventos (`AdEventKey`). Tarea diaria `publicidad_diaria`.
- API ViajAR para Rumbo y Viajecitos: `GET /api/viajar/v1/hoteles/` y `POST /api/viajar/v1/eventos/` → [VIAJAR.md](VIAJAR.md).
  Contrato acordado con los hilos de Rumbo y Viajecitos (se adoptó la propuesta v1 de Rumbo).
- Ciudad normalizada (`Hotel.city_key`, sin tildes) y coordenadas opcionales (`lat`, `lon`) para buscar cerca.
- Ficha pública: botón **Reservar** con pedido de reserva (queda «Pendiente», canal `rumbo`/`viajecitos`/`web`),
  cartel «Recomendado por Rumbo», fechas precargadas desde el link y conteo de vistas.
- Directorio: búsqueda por ciudad con hoteles **Destacados** primero, estrellas, promoción y precio desde.
- Panel → **Publicidad**: campaña actual (pausar/reanudar/cancelar pedido), KPIs (te vieron, visitas, clics,
  reservas), gráfico diario, origen, ciudades, embudo y planes para contratar. Métricas suma canales Rumbo y Viajecitos.
- CoreX Hub: `corex_agent/` + `tenants/corex.py` (alta de hotel con link para definir contraseña, suspensión,
  métricas) y endpoints de publicidad → [HUB.md](HUB.md). Página `/definir/<uid>/<token>`.
  En CoreXit (rama `Claude`): Hostelar en `corex_setup` y en `docs/API_SAAS.md`.
- Tests: `ads/tests.py` (flujo de publicidad completo y Hub).

## Decisiones
- Precios de los planes: **provisorios** (Visible $9.900, Destacado $19.900, Premium $34.900 por mes). Franco los
  define; el Hub los cambia con `POST corex/v1/publicidad/planes/`.
- El cobro no pasa por Hostelar: el pedido abre ticket en el Hub y el staff activa la campaña.
- Impresión = el hotel apareció en un resultado; vista = abrieron la ficha; clic = tocaron reservar/abrir; reserva =
  pedido de reserva atribuido. Vistas web: una por navegador, hotel y día.
- Rumbo Plus (sin anuncios) pide `patrocinados=0`.

## Qué falta
- Que Franco confirme precios y nombres de planes.
- Deploy (no hay servicio de Hostelar en el VPS todavía): dominio, `.env` (`HOSTELAR_PUBLIC_URL`, `VIAJAR_TOKEN`,
  tokens del Hub), cron de `publicidad_diaria` y `corex_push_metricas`, y `corex_setup hostelar` en el Hub.
- Pantalla en el Hub para la bandeja de pedidos de publicidad (hoy: ticket + API).
- Emails al hotel por pedido de reserva nuevo y al huésped al confirmar; reseñas (puntaje/opiniones van en null).
