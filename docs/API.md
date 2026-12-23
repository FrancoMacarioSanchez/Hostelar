# API de Hostelar

Base: `/api`. Errores en JSON (`detail` o `errors`).

## Pública sin clave
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/directory/?q=&city=` | Hoteles publicados (perfil + marca) |
| GET | `/api/directory/<slug>/` | Hotel + habitaciones, camas, beneficios, servicios, membresías |
| GET | `/api/directory/<slug>/availability/?check_in=&check_out=&guests=` | Habitaciones privadas y camas libres, con tarifa por noche. Lo que no llega a la estadía mínima va en `min_stay` |
| POST | `/api/signup/` | Alta de hotel (`hotel_name`, `email`, `password`, `slug?`, `kind?`, `city?`, `demo?`) |
| POST | `/api/auth/login/` · `/api/auth/refresh/` | JWT |

| POST | `/api/directory/<slug>/request/` | Pedido de reserva desde la ficha pública (`room`, `bed?`, `check_in`, `check_out`, `guests`, `guest_name`, `guest_email`, `guest_phone?`, `notes?`, `origen?`, `imp?`). Queda «Pendiente», o «Esperando pago» si el hotel cobra seña (`status`, `deposit`, `hold_until`, `pay_url`). Devuelve `portal`, el link del huésped. |
| POST | `/api/auth/definir/` | Define la contraseña con el link del alta desde el Hub (`uid`, `token`, `password`). |

ViajAR (Rumbo, Viajecitos): `/api/viajar/v1/hoteles/` y `/api/viajar/v1/eventos/` → [VIAJAR.md](VIAJAR.md).
CoreX Hub: `/corex/v1/` → [HUB.md](HUB.md).

## Pública con API key (header `X-API-Key`)
Para publicistas/canales. Las claves se crean en el panel (se guardan hasheadas, se muestran una sola vez).
- `GET /api/h/<slug>/public/hotel/`
- `GET /api/h/<slug>/public/availability/?check_in=YYYY-MM-DD&check_out=YYYY-MM-DD&guests=2`

Los módulos desactivados por el hotel (`modules`) se omiten de la respuesta.

## Panel (JWT `Authorization: Bearer`, solo staff del hotel)
`/api/h/<slug>/api/` + `amenities`, `rooms`, `beds`, `services`, `memberships`, `members`, `bookings` (CRUD), `bookings/availability/`, `api-keys`, además de `dashboard/` y `settings/` (GET/PATCH: perfil, marca, módulos).
Las reservas validan superposición (por habitación privada o por cama) y calculan el total con descuento de membresía.

## Huéspedes, ficha QR, métricas y fotos (panel, JWT)
- `guests/` CRUD (`?q=` busca por nombre, documento o email) y `guests/<id>/stays/`. Datos: identidad, contacto, motivo de viaje, emergencia, patente, dieta, consentimiento, VIP y notas internas.
- `checkins/` (POST crea la ficha con token de 3 días, opcionalmente ligada a una `booking`), `checkins/<id>/approve/` (crea o actualiza el huésped por documento y lo liga a la reserva) y `reject/`.
- `metrics/?from=&to=`: ocupación, ingresos, ADR, RevPAR, estadía media, anticipación, cancelaciones, % con membresía, huéspedes nuevos y recurrentes, series diarias, ingresos por habitación, canal y nacionalidades.
- `uploads/` (multipart `file`, jpg/png/webp/gif, máx 5 MB, se valida el contenido): devuelve `{url}` bajo `/media/<esquema>/`.

## Ficha QR pública (sin clave, con token)
- `GET /api/directory/<slug>/checkin/<token>/` datos mínimos de la reserva y marca del hotel.
- `POST` mismo path con los campos del huésped + `accepted_terms: true` (+ `companions`). Solo se aceptan campos permitidos (nunca `is_vip` ni `notes`); queda "Para revisar" hasta que el staff apruebe.

## Publicidad (panel, JWT)
- `ads/` planes, campañas del hotel y su ciudad. `ads/request/` (POST `plan`, `cities`, `promo_text`) pide un plan.
- `ads/campaigns/<id>/` PATCH `promo_text`, `cities`, `action: pause|resume`; DELETE cancela un pedido no activado.
- `ads/metrics/?from=&to=`: impresiones, vistas, clics y reservas (totales, con publicidad, por origen, ciudad y día).

## Operación (panel, JWT) → [OPERACION.md](OPERACION.md)
| Ruta (bajo `/api/h/<slug>/`) | Qué hace |
|---|---|
| `calendar/?from=&days=` | Unidades con precio por noche, reservas y bloqueos |
| `rates/`, `blocks/`, `feeds/` (+ `feeds/<id>/sync/`) | Tarifas, bloqueos y canales iCal |
| `tasks/`, `housekeeping/` | Tareas y estado de limpieza. Es lo único que ve el rol Limpieza |
| `bookings/<id>/account/` | Cuenta: consumos, pagos, facturas, WhatsApp, link del huésped |
| `bookings/<id>/charges/`, `payments/`, `invoice/`, `resend/` · `invoices/<id>/` | Movimientos de la cuenta y comprobantes |
| `cash/` | Caja abierta y cerradas. POST `action`: `open`, `move`, `close` |
| `requests/<id>/answer/`, `reviews/<id>/reply/` | Pedidos de huéspedes y respuesta a reseñas |
| `collect/`, `collect/mercadopago/`, `collect/facturar/`, `team/` | Solo dueño |

## Huésped (sin clave, con el token de la reserva)
- `GET /api/directory/<slug>/estadia/<token>/`: reserva, cuenta, wifi, servicios, descuentos cerca.
- `POST` mismo path con `action`: `pay`, `check`, `cancel`, `checkin`, `service`, `review`.
- `POST /api/directory/<slug>/mp/<token>/`: aviso de Mercado Pago. `GET …/ical/<token>.ics`: calendario para otros canales.
