# Landing en 3D (Hostelar, 2026-12-24)

Pedido de Franco: «Haceme las mejores landings modernas y con buenas animaciones, objetos 3d, etc». Aprobó el estilo con las de corexit.tech y pidió pasar estas a `main` al terminar. Reemplaza el estilo iOS ([SESION-landings-ios.md](SESION-landings-ios.md)).

## Qué se hizo
Una escena 3D fija detrás de los textos: al bajar, la cámara viaja de una parada a la otra, y los objetos responden a los controles de la página.
- Portada: el hostel abierto, con viajeros que entran y ocupan su cama.
- Cuchetas: se eligen las camas y se ven ocupadas.
- Una venta se descuenta a la vez en la web, el celular y el cartel.
- La marca: la paleta y los bordes elegidos cambian la fachada y toda la página.

Se mantienen los planes, los enlaces y las secciones que ya estaban. Los datos de los ejemplos son inventados.

## Dónde está cada cosa
- Página: `frontend/src/pages/Landing.jsx`. Estilos, letra, escena compilada e imágenes: `frontend/src/landing/`.
- **La escena se edita en CoreXit**, `tools/escenas/src/propias/hostelar.js`, y se compila con `node build.mjs hostelar` con los dos repos clonados al lado. `escena.js`, `barrio.css` y la letra son copias: no se editan acá.
- `fija.webp` es lo que se ve sin WebGL y `og.jpg` lo que aparece al compartir el enlace. Se rehacen con `tools/escenas/fotos.cjs`.

## Verificado
- `npm run build` en verde; ir a otra pantalla y volver desmonta y monta bien la escena. El backend no se tocó.
- Navegador: controles, día y noche, 1280 y 390 px, movimiento reducido y sin WebGL.
- **Sin verificar:** fluidez en celulares y computadoras reales.

## Falta
- Deploy (compilar el frontend), con orden escrita de Franco.

## Nota
La escena se baja aparte y solo en la landing: queda fuera de lo que guarda la PWA. El tema sigue siendo el de la app (clase `.dark`).

## Versión celular (2026-12-25)
Pedido de Franco: «Revisa la version mobile que anda medio medio. Optimizalo y mergea todos los cambios».
- La escena usa justo el lugar que deja libre el texto; la ficha queda quieta al pie y se desvanece al irse. Celular acostado: texto y escena lado a lado.
- Mientras carga el 3D, la portada muestra una foto de la misma escena (`fija-cel.webp` y `fija-cel-noche.webp`).
- En celular la escena se arma con menos facetas y el motor ajusta resolución y ritmo según el equipo.
- El motor y los estilos se editan en CoreXit (`tools/escenas`, `docs/SESION-landings-3d.md`) y se recompilan hacia acá.
- **Sin verificar en celulares reales.** Falta el deploy (orden escrita de Franco).

## Textos más argentinos (2026-12-25, pedido de Franco)
- Los textos de la landing usan voseo y palabras de acá («al toque», «de una», «posta», «laburo», «sin bardo»), sin malas palabras. Precios, límites, preguntas legales y técnicas dicen lo mismo que antes.
- Los títulos grandes van en líneas de hasta 18 letras para que entren en un celular de 360 px.
