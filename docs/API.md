# API de Hostelar

Base: `/api`. Errores en JSON (`detail` o `errors`).

## Pública sin clave
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/directory/?q=&city=` | Hoteles publicados (perfil + marca) |
| GET | `/api/directory/<slug>/` | Hotel + habitaciones, camas, beneficios, servicios, membresías |
| GET | `/api/directory/<slug>/availability/?check_in=&check_out=&guests=` | Habitaciones privadas y camas libres |
| POST | `/api/signup/` | Alta de hotel (`hotel_name`, `email`, `password`, `slug?`, `kind?`, `city?`, `demo?`) |
| POST | `/api/auth/login/` · `/api/auth/refresh/` | JWT |

| POST | `/api/directory/<slug>/request/` | Pedido de reserva desde la ficha pública (`room`, `bed?`, `check_in`, `check_out`, `guests`, `guest_name`, `guest_email`, `guest_phone?`, `notes?`, `origen?`, `imp?`). Queda «Pendiente». |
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
