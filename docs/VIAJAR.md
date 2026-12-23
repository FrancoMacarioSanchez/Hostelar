# Contrato ViajAR (Hostelar ⇄ Rumbo ⇄ Viajecitos)

ViajAR es el ecosistema de viajes de CoreX: **Hostelar** (reservas de hoteles y hostels), **Rumbo** (viajes en grupo)
y **Viajecitos** (red de comercios para viajeros). Hostelar es el proveedor de hoteles; Rumbo y Viajecitos los muestran
y le devuelven eventos para que cada hotel vea sus métricas de publicidad.

Configuración en Hostelar (`.env`): `HOSTELAR_PUBLIC_URL` (URL pública del frontend, para armar links absolutos) y
`VIAJAR_TOKEN` (el mismo valor en el `.env` de Rumbo y de Viajecitos).

## 1. `GET /api/viajar/v1/hoteles/`
Lectura pública (no hace falta token).

| Parámetro | Descripción |
|---|---|
| `ciudad` | Texto libre. Sin tildes ni mayúsculas y por coincidencia parcial: `bariloche` encuentra «San Carlos de Bariloche». |
| `lat`, `lon` | Alternativa a `ciudad`: hoteles a menos de 30 km (solo los que cargaron coordenadas en Mi marca). |
| `desde`, `hasta`, `huespedes` | Opcionales (YYYY-MM-DD). Con fechas, `precio_desde` y `disponible` salen de la disponibilidad real. |
| `origen` | `rumbo`, `viajecitos` o `hostelar`. Define el canal del anuncio y a quién se atribuyen las métricas. |
| `limite` | 1 a 20 (6 por defecto). |
| `patrocinados` | `0` = solo orgánicos, nada marcado como patrocinado (p. ej. cuentas Plus de Rumbo, sin anuncios). |
| `contar` | `0` = no suma impresiones (si cacheás y medís la vista vos con `eventos`). |

Respuesta 200:
```json
{"ciudad": "Bariloche", "resultados": [{
  "id": "sur-hostel", "nombre": "Sur Hostel", "tipo": "hostel", "ciudad": "San Carlos de Bariloche",
  "direccion": "", "lat": null, "lon": null, "foto": "https://…", "logo": null, "estrellas": 0,
  "descripcion_corta": "…", "precio_desde": 18000.0, "moneda": "ARS", "disponible": true,
  "puntaje": 4.7, "opiniones": 12, "patrocinado": true, "etiqueta": "Destacado",
  "promocion": "10% off reservando con Rumbo",
  "url": "https://<hostelar>/hotel/sur-hostel?origen=rumbo&imp=<token>&desde=…", "impresion": "<token opaco>"}]}
```
- Orden: primero los hoteles con campaña activa en esa ciudad cuyo plan incluye el canal del `origen` (por prioridad
  del plan, rotando al azar entre iguales); después los orgánicos (por estrellas, puntaje y nombre).
- `id` es el slug del hotel. `tipo`: `hotel`, `hostel` u `otro`. `puntaje` (1 a 5) y `opiniones` (cantidad) salen de las
  reseñas de quienes se alojaron; null si el hotel todavía no tiene.
- Cada resultado suma una **impresión** al responder (salvo `contar=0`).
- `url` lleva a la ficha pública del hotel (`/hotel/<slug>`). Al abrirla se cuenta la **vista** y, si la persona
  pide una reserva ahí, la reserva queda con canal `rumbo`/`viajecitos` y suma una **reserva** en Publicidad.

La ficha completa (habitaciones, servicios) sigue en `GET /api/directory/<slug>/` y la disponibilidad en
`GET /api/directory/<slug>/availability/` (docs/API.md).

## 2. `POST /api/viajar/v1/eventos/`
Header `Authorization: Bearer <VIAJAR_TOKEN>` (obligatorio).
```json
{"origen": "rumbo", "eventos": [
  {"tipo": "vista", "hotel_id": "sur-hostel", "ciudad": "Bariloche", "impresion": "<token>", "fecha": "2026-12-15T10:00:00-03:00", "ref": "<hash anónimo del viaje>"}
]}
```
- `tipo`: `impresion`, `vista`, `clic` o `reserva`. `hotel_id` (o `hotel`) = slug. Hasta 500 eventos por llamada.
- `fecha` opcional (si es futura o de hace más de 7 días se toma hoy). `cantidad` opcional para agregados.
- Idempotente por (impresion, tipo, ref, día): si reintentás, cuenta como duplicado.
- Sin datos personales: `ref` es un hash anónimo.
- Respuesta 202: `{"aceptados": 2, "duplicados": 0, "rechazados": [{"indice": 2, "error": "…"}]}`.

## 3. Eventos del propio Hostelar
El frontend de Hostelar manda `POST /api/directory/<slug>/track/` (`{"tipo": "vista", "origen", "imp", "visitante"}`)
al abrir la ficha: una vista por navegador, hotel y día. No hace falta que Rumbo ni Viajecitos lo usen.

## 4. Viajes de Viajecitos a Rumbo
Desde diciembre de 2026 Viajecitos comparte un viaje armado con `GET {VIAJECITOS_URL}/api/viajar/viaje/<token>/` y Rumbo
lo importa. El contrato está en `docs/VIAJAR.md` de Viajecitos. Hostelar no lo consume y no tiene que cambiar nada.
