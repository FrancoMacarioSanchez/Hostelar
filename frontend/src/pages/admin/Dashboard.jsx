import { motion } from 'framer-motion'
import { ArrowDownToLine, ArrowUpFromLine, BedDouble, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Empty, Page, Spinner } from '../../components/ui'
import { hotelApi, money } from '../../lib/api'
import { useAuth } from '../../lib/auth'

const Stat = ({ icon: I, label, value, i }) => (
  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }} className="card p-4">
    <div className="flex items-center gap-2 text-muted text-xs font-semibold uppercase"><I size={14} />{label}</div><p className="text-2xl md:text-3xl font-extrabold mt-2">{value}</p>
  </motion.div>
)

export default function Dashboard() {
  const [d, setD] = useState(null)
  const { hotel } = useAuth()
  useEffect(() => { hotelApi('/api/dashboard/').then(setD) }, [])
  if (!d) return <Spinner />
  const max = Math.max(d.units, 1)
  return (
    <Page title={`Hola, ${hotel.name}`} subtitle="Resumen de hoy">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Stat i={0} icon={BedDouble} label="Ocupación" value={`${d.occupancy_pct}%`} />
        <Stat i={1} icon={ArrowDownToLine} label="Llegadas hoy" value={d.arrivals_today} />
        <Stat i={2} icon={ArrowUpFromLine} label="Salidas hoy" value={d.departures_today} />
        <Stat i={3} icon={Wallet} label="Ingresos del mes" value={money(d.revenue_month, hotel.currency)} />
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-2"><h2 className="font-bold mb-1">Próximos 14 días</h2><p className="text-xs text-muted mb-4">{d.units} unidades (habitaciones privadas + camas)</p>
          <div className="flex items-end gap-1.5 h-40">{d.forecast.map((f, i) => (
            <div key={f.date} className="flex-1 flex flex-col justify-end h-full group relative" title={`${f.date}: ${f.occupied}/${f.units}`}>
              <motion.div initial={{ height: 0 }} animate={{ height: `${(f.occupied / max) * 100}%` }} transition={{ delay: i * 0.03, type: 'spring' }} className="bg-gradient-to-t from-brand to-accent rounded-t-md min-h-[3px]" />
              <span className="text-[9px] text-muted text-center mt-1">{f.date.slice(8)}</span></div>))}</div></div>
        <div className="card p-5"><h2 className="font-bold mb-3">Próximas llegadas</h2>
          {!d.upcoming.length ? <p className="text-sm text-muted">Sin reservas próximas.</p> : <ul className="space-y-3">{d.upcoming.map((u) => (
            <li key={u.id} className="flex justify-between text-sm"><span><b>{u.guest_name}</b><br /><span className="text-muted text-xs">{u.room__name}</span></span><span className="text-xs text-muted text-right">{u.check_in}<br />→ {u.check_out}</span></li>))}</ul>}</div>
      </div>
      {!d.rooms && <div className="mt-6"><Empty text="Empezá cargando tus habitaciones en la sección Habitaciones." /></div>}
    </Page>
  )
}
