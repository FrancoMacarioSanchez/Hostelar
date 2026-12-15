# Hostelar ⇄ CoreX Hub

Hostelar implementa el contrato `docs/API_SAAS.md` del Hub (repo CoreXit) con `corex_agent/` (copia de
`sdk/corex_agent` del Hub), montado en `/corex/v1/` del dominio público. Ganchos en `tenants/corex.py`.

## Configuración (`.env`)
`COREX_AGENT_TOKEN` (el «API token» del servicio en el Hub), `COREX_HUB_URL`, `COREX_HUB_INGEST_TOKEN`,
`HOSTELAR_PUBLIC_URL`. El servicio se llama `hostelar`.

## Estándar (API_SAAS.md)
- `POST tenants/`: crea el hotel (esquema = `schema_name` del Hub; slug a partir de `nombre`; ciudad de `ciudad` o
  `cliente.ciudad`). El dueño (`admin.email`) se crea sin contraseña y la respuesta trae `link_definir_contrasena`
  (`/definir/<uid>/<token>` en el frontend) para mandárselo.
- `suspender/`: despublica el hotel y el panel responde 402. `reactivar/` lo desbloquea (la publicación la vuelve a
  prender el hotel desde Mi marca).
- `metricas/` y `python manage.py corex_push_metricas`: contadores `reservas_creadas`, `reservas_monto`,
  `reservas_viajar` (de Rumbo/Viajecitos), `noches_ocupadas`, `pub_impresiones`, `pub_vistas`, `pub_clics`,
  `pub_reservas`; niveles `ocupacion_pct`, `unidades`, `huespedes`, `pub_campania_activa` (0/1).

## Publicidad (propio de Hostelar)
Los planes se cobran desde el Hub. Flujo: el hotel elige un plan en **Publicidad** → queda una campaña
«solicitada» y se abre un ticket en el Hub (`POST tickets/`, referencia `PUB-<id>`) → el equipo cobra y la activa.

| Método | Ruta | Uso |
|---|---|---|
| GET | `publicidad/planes/` | Planes con precio, prioridad, ciudades y canales. |
| POST | `publicidad/planes/` | Crea o actualiza por `code`: `{"planes": [{"code": "visible", "price": 12000, "max_cities": 1, "channels": ["hostelar","viajecitos"], …}]}` |
| GET | `publicidad/campanias/?estado=solicitada` | Bandeja de pedidos de todos los hoteles. |
| GET | `tenants/<schema>/publicidad/` | Campañas del hotel y totales de los últimos 30 días. |
| POST | `tenants/<schema>/publicidad/` | `{"accion": "activar", "campania": 12, "dias": 30}` · `renovar` (suma desde el vencimiento) · `pausar` · `reanudar` · `cancelar` · `crear` (`plan`, `ciudades`, `promocion`; se activa directo). Opcional `desde`, `hasta`, `referencia_hub`. |

Planes iniciales (precios **provisorios**, migración `ads/0002`): Visible $9.900 (1 ciudad, Hostelar + Viajecitos),
Destacado $19.900 (2 ciudades, suma Rumbo), Premium $34.900 (5 ciudades, primer lugar en todo).

Tarea diaria: `python manage.py publicidad_diaria` (vence campañas terminadas y purga claves de eventos).
