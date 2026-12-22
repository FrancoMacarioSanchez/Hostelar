# Landing con estilo iOS (Hostelar, 2026-12-22)

Pedido de Franco: rehacer todas las landings para que se vean como iOS. Cubre las doce: siete en CoreXit y las propias de AgendAR, Viajecitos, Rumbo, EntrenAR y Hostelar.

## Qué se hizo
- `frontend/src/pages/Landing.jsx` se reescribió completo. Mantiene los textos, las rutas (registro, hoteles, ingreso) y la prueba de paletas, que cambia el color de toda la página.
- Demos nuevas: reservar una cama, tablero del día y servicios.
- `frontend/src/ios/` tiene la hoja compartida, lo propio de Hostelar (`hostelar.css`), el sprite de íconos y el celular (`Celular.jsx`).
- La hoja se monta solo con la landing, para no pisar los estilos de la app. El modo oscuro usa el tema que ya tenía Hostelar (clase `.dark`), no `corex-theme`.

## Cómo está armado
- `ios.css` e `ios.js` son el sistema visual compartido: tema claro y oscuro, barra de vidrio, celulares dibujados, widgets, planes, preguntas. Sin dependencias y sin compilar.
- El original vive en CoreXit, `landing/static/landing/`. En los demás repos es una copia: se cambia allá y se copia acá.
- El color de cada sistema entra por `--tint`, `--tint-osc` (texto en modo oscuro) y `--w1` a `--w4` (fondo de pantalla).
- La letra es la del sistema en Apple e Inter en el resto (`fuentes/inter-var.woff2`, servida por nosotros).
- Los íconos son Phosphor, incluidos en la página como un único sprite SVG.
- El tema elegido se guarda en `localStorage` con la clave `corex-theme`.
- Con movimiento reducido no hay animaciones, y los precios salen de la base como antes.

## Notas y pendientes
- La prueba de paletas ya no guarda el estilo elegido fuera de la landing.
- `ios.js` no se usa acá: lo que hace está en React.
- Está en la rama `Claude`. Falta que Franco la revise, el merge a `main` y el deploy.
