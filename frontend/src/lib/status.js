// Estados de una reserva y de limpieza: [texto, clases de la etiqueta]
export const BOOKING = {
  awaiting: ['Esperando pago', 'bg-amber-500/15 text-amber-600 dark:text-amber-400'], pending: ['Pendiente', 'bg-amber-500/15 text-amber-600 dark:text-amber-400'],
  confirmed: ['Confirmada', 'bg-brand/15 text-brand'], checked_in: ['Check-in', 'bg-green-500/15 text-green-600 dark:text-green-400'],
  checked_out: ['Check-out', 'bg-line text-muted'], cancelled: ['Cancelada', 'bg-red-500/15 text-red-500'],
}
export const CLEAN = { clean: ['Limpia', 'bg-green-500/15 text-green-600 dark:text-green-400'], dirty: ['Para limpiar', 'bg-amber-500/15 text-amber-600 dark:text-amber-400'], cleaning: ['Limpiando', 'bg-brand/15 text-brand'] }
export const METHODS = [['cash', 'Efectivo'], ['transfer', 'Transferencia'], ['card', 'Tarjeta'], ['mercadopago', 'Mercado Pago'], ['other', 'Otro']]
export const VAT = [['CF', 'Consumidor final'], ['MT', 'Monotributo'], ['RI', 'Responsable inscripto'], ['EX', 'Exento']]
