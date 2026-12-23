# Operación del hotel

Todo vive en el esquema del hotel (`inventory/models.py`). El trabajo de fondo es un solo comando, `hostelar_tareas`,
por cron cada 2 minutos: libera reservas sin pagar, manda mails, lee calendarios de otros canales y resuelve facturas.

## Seña online (`inventory/mercadopago.py`)
- Cada hotel pega el Access Token de **su** cuenta en Cobros (cifrado con `CLAVE_CIFRADO`). Elige seña en %, total o nada.
- El pedido queda «Esperando pago» con el lugar guardado `hold_minutes`. Al pagar se confirma sola.
- El aviso de Mercado Pago no se cree por sí solo: se consulta el pago con el token del hotel y se comparan referencia,
  moneda y monto. Si el aviso no llega, el cron y el portal buscan el pago.
- Si pagó tarde y el lugar sigue libre, se confirma igual. Si ya no está, el pago queda «Para devolver» y se avisa al hotel.
- Las devoluciones se hacen a mano desde Mercado Pago y se marcan en la cuenta. Solo pesos (hotel en ARS).

## Avisos (`inventory/mailer.py`)
Cola `Message`: ningún mail sale durante el pedido web. Al hotel: pedido, pago, cancelación, servicio, reseña, devolución.
Al huésped: pedido o pago pendiente, confirmación, pago, días antes de llegar y después de irse (reseña).
WhatsApp son links `wa.me` con el texto armado: los manda la persona del hotel, no el sistema.

## Tarifas (`inventory/rates.py`)
Gana la regla de mayor prioridad que define precio; la estadía mínima se busca aparte. Lo ya reservado no cambia de
precio cuando cambia una tarifa: se recotiza solo si cambian fechas, unidad, socio o precio acordado. La recepción puede
saltearse la estadía mínima; la web no.

## Canales (`inventory/ical.py`)
Cada habitación o cama publicada afuera es un `CalendarFeed`: leemos su `.ics` cada 15 minutos (quedan como bloqueos) y
le damos el nuestro. iCal no es instantáneo: baja el riesgo de sobreventa, no lo elimina. Si se vendió dos veces, el
bloqueo queda en conflicto y aparece en el Panel y en el Calendario. Si un canal falla, no se libera nada.

## Limpieza
Al hacer check-out la unidad queda «Para limpiar» y se crea la tarea. Un arreglo puede sacar la habitación de la venta;
al marcarlo hecho se libera. El rol **Limpieza** solo entra a esa pantalla.

## Cuenta, caja y factura
Total = alojamiento + consumos. Los cobros en efectivo piden caja abierta y entran en ese turno. Una cuenta facturada no
se modifica sin nota de crédito. FacturAR se vincula con un código (`docs/PLUGIN_FACTURAR.md` de FacturAR, sistema `hostelar`).

## Portal del huésped y web propia
`/estadia/<hotel>/<token>`: el token es la llave, no hay usuario. El wifi se muestra recién con la reserva confirmada.
`widget.js` agrega el botón «Reservar» en cualquier página y abre `/reservar/<hotel>` en un marco.

## Reseñas
Una por reserva, con check-out hecho y hasta 60 días después. El hotel responde, no borra. El promedio se guarda en
`Hotel.rating` y viaja a Rumbo y Viajecitos (`puntaje`, `opiniones`).
