import { Plus } from 'lucide-react'
import { useState } from 'react'
import BookingModal from '../../components/BookingModal'
import { Badge, Empty, Page, Spinner } from '../../components/ui'
import { money } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { fmtDay, fromToday } from '../../lib/dates'
import { useResource } from '../../lib/hooks'
import { BOOKING } from '../../lib/status'

export default function Bookings() {
  const [filter, setFilter] = useState('')
  const b = useResource('bookings', filter ? `?status=${filter}` : ''), rooms = useResource('rooms')
  const { hotel } = useAuth()
  const [edit, setEdit] = useState(null)
  if (!b.items || !rooms.items) return <Spinner />
  return (
    <Page title="Reservas" subtitle="Sin superposiciones: el sistema valida cada fecha" action={<button className="btn-primary" disabled={!rooms.items.length} onClick={() => setEdit({ room: rooms.items[0]?.id, check_in: fromToday(1), check_out: fromToday(2) })}><Plus size={16} />Nueva reserva</button>}>
      <div className="flex gap-2 mb-4 flex-wrap">{[['', 'Todas'], ...Object.entries(BOOKING).map(([k, v]) => [k, v[0]])].map(([k, l]) => <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={filter === k ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'}>{l}</button>)}</div>
      {!b.items.length ? <Empty text={filter ? 'No hay reservas con ese estado.' : 'No hay reservas.'} /> : <div className="card divide-y divide-line">{b.items.map((x) => (
        <button key={x.id} onClick={() => setEdit(x)} className="w-full text-left p-3 sm:p-4 flex flex-wrap gap-2 justify-between items-center hover:bg-brand/5 transition">
          <div><p className="font-semibold">{x.guest_name}</p><p className="text-xs text-muted">{x.room_name}{x.bed_label && ` · ${x.bed_label}`} · {fmtDay(x.check_in)} al {fmtDay(x.check_out)}</p></div>
          <div className="flex items-center gap-3"><span className="font-bold text-sm">{money(x.total, hotel.currency)}</span><Badge st={BOOKING[x.status]} /></div></button>))}</div>}
      <BookingModal value={edit} onClose={() => setEdit(null)} onSaved={b.load} />
    </Page>
  )
}
