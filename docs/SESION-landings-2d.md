# Sesión: landings en 2D (2026-12-29)

Pedido de Franco: «Quiero que me simplifiques las landings, volvamos a lo normal en 2D, se siente muy hecho por IA.
Busca en portales de páginas nuevas referencias y rehace todas las landings de nuevo». Reemplaza a las sesiones de landings 3D.

## Criterio (vale para todos los sistemas)
- Fondo blanco, titular plano a la izquierda, un color pleno por sistema y una franja clara detrás de las capturas.
- Capturas reales de cada producto con datos de demo. Sin 3D, sin degradés, sin animaciones al bajar, solo tema claro.
- Referencias miradas: galería SaaS de Lapa Ninja, Tiendanube, Basecamp, Fudo, Fathom Analytics, Alegra y Cal.com.

## En este repo
- `frontend/src/pages/Landing.jsx` rehecha con `src/landing/llano.css` y capturas. Se borraron la escena, `barrio.css` y las fotos fijas.
- Las demos de camas, canales y paletas se reemplazaron por capturas.

## Verificado
- `npm run build` OK. Capturas a 1280 y 375 px sin desborde. El backend no cambió.

## Falta
- Merge de `Claude` a `main` (donde haya `main`) y deploy: lo decide Franco.
