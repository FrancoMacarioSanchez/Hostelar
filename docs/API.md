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

## Pública con API key (header `X-API-Key`)
Para publicistas/canales. Las claves se crean en el panel (se guardan hasheadas, se muestran una sola vez).
- `GET /api/h/<slug>/public/hotel/`
- `GET /api/h/<slug>/public/availability/?check_in=YYYY-MM-DD&check_out=YYYY-MM-DD&guests=2`

Los módulos desactivados por el hotel (`modules`) se omiten de la respuesta.

## Panel (JWT `Authorization: Bearer`, solo staff del hotel)
`/api/h/<slug>/api/` + `amenities`, `rooms`, `beds`, `services`, `memberships`, `members`, `bookings` (CRUD), `bookings/availability/`, `api-keys`, además de `dashboard/` y `settings/` (GET/PATCH: perfil, marca, módulos).
Las reservas validan superposición (por habitación privada o por cama) y calculan el total con descuento de membresía.
