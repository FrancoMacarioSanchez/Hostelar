// Fechas en hora local: toISOString() pasa a UTC y a la noche devuelve el día siguiente
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parse = (s) => new Date(`${s}T12:00:00`)
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
export const today = () => iso(new Date())
export const fromToday = (n) => addDays(today(), n)
export const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5)
export const fmtDay = (s) => parse(s).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })
export const fmtShort = (s) => parse(s).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })
export const fmtTime = (s) => new Date(s).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const nights = (n) => `${n} noche${n === 1 ? '' : 's'}`
