import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { Page, Spinner } from '../../components/ui'
import { hotelApi, money } from '../../lib/api'
import { useAuth } from '../../lib/auth'

const iso = (d) => d.toISOString().slice(0, 10)
const shift = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }
const PERIODS = [['7 días', 7], ['30 días', 30], ['90 días', 90], ['Año', 365]]

function Kpi({ label, value, hint, i }) {
  return <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="card p-4"><p className="text-xs font-semibold text-muted uppercase">{label}</p><p className="text-2xl font-extrabold mt-1">{value}</p>{hint && <p className="text-xs text-muted mt-0.5">{hint}</p>}</motion.div>
}

function Bars({ data, pick, fmt, color = 'from-brand to-accent' }) {
  const max = Math.max(...data.map(pick), 1)
  return (
    <div className="flex items-end gap-px h-36" role="img" aria-label="Gráfico de barras diario">{data.map((d, i) => (
      <div key={d.date} className="flex-1 h-full flex items-end" title={`${d.date}: ${fmt(pick(d))}`}>
        <motion.div initial={{ height: 0 }} animate={{ height: `${(pick(d) / max) * 100}%` }} transition={{ delay: Math.min(i * 0.008, 0.5) }} className={`w-full bg-gradient-to-t ${color} rounded-t-sm min-h-[2px]`} />
      </div>))}</div>
  )
}

function Rank({ rows, name, val, fmt }) {
  const max = Math.max(...rows.map(val), 1)
  if (!rows.length) return <p className="text-sm text-muted">Sin datos en el período.</p>
  return <ul className="space-y-2.5">{rows.map((r) => (
    <li key={name(r)}><div className="flex justify-between text-sm"><span className="truncate">{name(r)}</span><b>{fmt(val(r))}</b></div>
      <div className="h-1.5 bg-line rounded-full mt-1 overflow-hidden"><motion.div initial={{ width: 0 }} animate={{ width: `${(val(r) / max) * 100}%` }} className="h-full bg-brand rounded-full" /></div></li>))}</ul>
}

export default function Metrics() {
  const { hotel } = useAuth(), cur = hotel.currency
  const [range, setRange] = useState({ from: shift(-30), to: shift(1) }), [d, setD] = useState(null)
  useEffect(() => { setD(null); hotelApi(`/api/metrics/?from=${range.from}&to=${range.to}`).then(setD).catch(() => setD(null)) }, [range])
  const SRC = { manual: 'Recepción', web: 'Web propia', api: 'API / canales' }
  return (
    <Page title="Métricas" subtitle="Indicadores clave del período" action={
      <div className="flex flex-wrap gap-2 items-center">{PERIODS.map(([l, n]) => <button key={l} onClick={() => setRange({ from: shift(-n), to: shift(1) })} className="btn-ghost !py-1.5">{l}</button>)}
        <input type="date" aria-label="Desde" className="input !w-auto !py-1.5" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <input type="date" aria-label="Hasta" className="input !w-auto !py-1.5" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></div>}>
      {!d ? <Spinner /> : <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">{[
          ['Ocupación', `${d.occupancy_pct}%`, `${d.occupied_nights} noches vendidas`], ['Ingresos', money(d.revenue, cur), `${d.bookings} reservas`],
          ['ADR (tarifa media)', money(d.adr, cur), 'por noche ocupada'], ['RevPAR', money(d.revpar, cur), 'ingreso por unidad disponible'],
          ['Estadía media', `${d.avg_stay} noches`], ['Anticipación', `${d.avg_lead_days} días`, 'reserva → llegada'],
          ['Cancelaciones', `${d.cancellation_pct}%`], ['Con membresía', `${d.members_pct}%`, 'de las reservas'],
          ['Huéspedes', d.guests, `${d.returning_guests} recurrentes`], ['Nuevos huéspedes', d.new_guests, 'fichas creadas'],
          ['Unidades', d.units, 'habitaciones privadas + camas'], ['Días', d.days]].map(([l, v, h], i) => <Kpi key={l} label={l} value={v} hint={h} i={i} />)}</div>
        <div className="grid lg:grid-cols-2 gap-4 mb-4">
          <div className="card p-5"><h2 className="font-bold mb-3">Ocupación diaria <span className="text-xs text-muted font-normal">(unidades ocupadas)</span></h2><Bars data={d.series} pick={(x) => x.occupied} fmt={(v) => `${v} u.`} /></div>
          <div className="card p-5"><h2 className="font-bold mb-3">Ingresos diarios</h2><Bars data={d.series} pick={(x) => x.revenue} fmt={(v) => money(v, cur)} color="from-accent to-brand" /></div></div>
        <div className="grid md:grid-cols-3 gap-4">
          <div className="card p-5"><h2 className="font-bold mb-3">Ingresos por habitación</h2><Rank rows={d.by_room} name={(r) => r.name} val={(r) => r.revenue} fmt={(v) => money(v, cur)} /></div>
          <div className="card p-5"><h2 className="font-bold mb-3">Canal de reserva</h2><Rank rows={d.by_source} name={(r) => SRC[r.source] || r.source} val={(r) => r.bookings} fmt={(v) => `${v} res.`} /></div>
          <div className="card p-5"><h2 className="font-bold mb-3">Nacionalidades</h2><Rank rows={d.nationalities} name={(r) => r.name} val={(r) => r.count} fmt={(v) => v} /></div></div></>}
    </Page>
  )
}
