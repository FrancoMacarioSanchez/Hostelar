import { useEffect, useState } from 'react'
import { Bars, Kpi, Rank } from '../../components/charts'
import { Page, Spinner } from '../../components/ui'
import { hotelApi, money } from '../../lib/api'
import { useAuth } from '../../lib/auth'

const iso = (d) => d.toISOString().slice(0, 10)
const shift = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }
const PERIODS = [['7 días', 7], ['30 días', 30], ['90 días', 90], ['Año', 365]]

export default function Metrics() {
  const { hotel } = useAuth(), cur = hotel.currency
  const [range, setRange] = useState({ from: shift(-30), to: shift(1) }), [d, setD] = useState(null)
  useEffect(() => { setD(null); hotelApi(`/api/metrics/?from=${range.from}&to=${range.to}`).then(setD).catch(() => setD(null)) }, [range])
  const SRC = { manual: 'Recepción', web: 'Página en Hostelar', api: 'API / canales', rumbo: 'Rumbo', viajecitos: 'Viajecitos', widget: 'Botón en tu web' }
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
