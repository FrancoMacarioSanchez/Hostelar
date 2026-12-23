# Hostelar

Sistema de gestión para hoteles y hostels: habitaciones, camas, beneficios, servicios, membresías, reservas y una **API de disponibilidad** para publicar cada establecimiento en otros sitios.

- **Backend**: Django 5 + PostgreSQL + django-tenants (un esquema por hotel) + DRF + JWT.
- **Frontend**: React + Vite + Tailwind + Framer Motion, PWA instalable, tema claro/oscuro, landing con parallax.
- **Personalización por hotel**: colores, tipografía, bordes, logo, portada, tema por defecto y módulos activables.

## Levantar en desarrollo
```bash
docker run -d --name hpg -e POSTGRES_USER=hostelar -e POSTGRES_PASSWORD=hostelar -e POSTGRES_DB=hostelar -p 5432:5432 postgres:16
cd backend && python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
python manage.py migrate_schemas --shared && python manage.py runserver     # :8000
cd ../frontend && npm install && npm run dev                                 # :5173 (proxy /api → :8000)
```
Tests: `cd backend && python manage.py test` (necesita PostgreSQL). Producción: `docker compose up` con `DJANGO_SECRET_KEY` en `.env`.

## Multi-tenant
Cada hotel es una fila `tenants.Hotel` (esquema público) con su esquema PostgreSQL propio. El middleware ([middleware.py](backend/hostelar/middleware.py)) resuelve el hotel por la ruta `/api/h/<slug>/...` (o por dominio propio vía `Domain`). Los usuarios viven en el esquema público y pertenecen a un hotel; `IsHotelStaff` impide acceder a otro hotel.

## API
Ver [docs/API.md](docs/API.md). Ecosistema ViajAR (Rumbo y Viajecitos): [docs/VIAJAR.md](docs/VIAJAR.md). CoreX Hub: [docs/HUB.md](docs/HUB.md).

## Operación del hotel
Seña con Mercado Pago, avisos por mail y WhatsApp, calendario con arrastre, Booking/Airbnb por iCal, tarifas por
temporada, reseñas verificadas, limpieza, cuenta y caja, facturas con FacturAR, portal del huésped y botón de reservas
para la web del hotel. Cómo funciona cada parte: [docs/OPERACION.md](docs/OPERACION.md).

## Publicidad
Los hoteles contratan planes (Visible, Destacado, Premium) para salir primero a quien busca su ciudad en Hostelar,
Viajecitos y los viajes de Rumbo. La sección **Publicidad** del panel muestra cuántas personas los vieron, visitas,
clics y reservas por origen y ciudad. Los planes se cobran y activan desde el Hub.
