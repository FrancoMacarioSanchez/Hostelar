import { Plus, QrCode, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Empty, Field, Modal, Page, Spinner } from '../../components/ui'
import { crud, money } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useResource } from '../../lib/hooks'

const ST = { pending: ['Pendiente', 'bg-amber-500/15 text-amber-500'], confirmed: ['Confirmada', 'bg-brand/15 text-brand'], checked_in: ['Check-in', 'bg-green-500/15 text-green-500'], checked_out: ['Check-out', 'bg-line text-muted'], cancelled: ['Cancelada', 'bg-red-500/15 text-red-500'] }
const day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

export default function Bookings() {
  const [filter, setFilter] = useState('')
  const b = useResource('bookings', filter ? `?status=${filter}` : ''), rooms = useResource('rooms'), members = useResource('members'), guests = useResource('guests'), nav = useNavigate()
  const { hotel } = useAuth()
  const [edit, setEdit] = useState(null), [err, setErr] = useState('')
  if (!b.items || !rooms.items) return <Spinner />
  const set = (k, v) => setEdit({ ...edit, [k]: v })
  const room = rooms.items.find((r) => r.id === +edit?.room)
  const open = (x) => { setErr(''); setEdit(x) }
  const save = async (e) => {
    e.preventDefault(); setErr('')
    const { id, room_name, bed_label, total, created_at, ...body } = edit
    body.bed = room?.kind === 'dorm' ? body.bed || null : null; body.member = body.member || null; body.guest = body.guest || null
    try { await (id ? b.update(id, body) : b.create(body)); setEdit(null) } catch (x) { setErr(x.message) }
  }
  return (
    <Page title="Reservas" subtitle="Sin superposiciones: el sistema valida cada fecha" action={<button className="btn-primary" disabled={!rooms.items.length} onClick={() => open({ room: rooms.items[0]?.id, bed: '', guest: '', guest_name: '', guest_email: '', guest_phone: '', guests: 1, check_in: day(1), check_out: day(2), status: 'confirmed', source: 'manual', member: '', notes: '' })}><Plus size={16} />Nueva reserva</button>}>
      <div className="flex gap-2 mb-4 flex-wrap">{[['', 'Todas'], ...Object.entries(ST).map(([k, v]) => [k, v[0]])].map(([k, l]) => <button key={k} onClick={() => setFilter(k)} className={filter === k ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'}>{l}</button>)}</div>
      {!b.items.length ? <Empty text="No hay reservas." /> : <div className="card divide-y divide-line">{b.items.map((x) => (
        <button key={x.id} onClick={() => open({ ...x, bed: x.bed || '', member: x.member || '', guest: x.guest || '' })} className="w-full text-left p-3 sm:p-4 flex flex-wrap gap-2 justify-between items-center hover:bg-brand/5 transition">
          <div><p className="font-semibold">{x.guest_name}</p><p className="text-xs text-muted">{x.room_name}{x.bed_label && ` · ${x.bed_label}`} · {x.check_in} → {x.check_out}</p></div>
          <div className="flex items-center gap-3"><span className="font-bold text-sm">{money(x.total, hotel.currency)}</span><span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${ST[x.status][1]}`}>{ST[x.status][0]}</span></div></button>))}</div>}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar reserva' : 'Nueva reserva'}>{edit && <form onSubmit={save} className="space-y-3">
        <Field label="Huésped guardado (opcional)"><select className="input" value={edit.guest} onChange={(e) => set('guest', e.target.value ? +e.target.value : '')}><option value="">Nuevo / sin ficha</option>{guests.items?.map((g) => <option key={g.id} value={g.id}>{g.full_name} {g.doc_number && `· ${g.doc_number}`}</option>)}</select></Field>
        <Field label="Nombre en la reserva"><input className="input" required={!edit.guest} value={edit.guest_name} onChange={(e) => set('guest_name', e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Email"><input type="email" className="input" value={edit.guest_email} onChange={(e) => set('guest_email', e.target.value)} /></Field>
          <Field label="Teléfono"><input className="input" value={edit.guest_phone} onChange={(e) => set('guest_phone', e.target.value)} /></Field>
          <Field label="Llegada"><input type="date" required className="input" value={edit.check_in} onChange={(e) => set('check_in', e.target.value)} /></Field>
          <Field label="Salida"><input type="date" required className="input" value={edit.check_out} onChange={(e) => set('check_out', e.target.value)} /></Field>
          <Field label="Habitación"><select className="input" value={edit.room} onChange={(e) => setEdit({ ...edit, room: +e.target.value, bed: '' })}>{rooms.items.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
          {room?.kind === 'dorm' && <Field label="Cama"><select className="input" required value={edit.bed} onChange={(e) => set('bed', +e.target.value)}><option value="">Elegir…</option>{room.beds.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>}
          <Field label="Estado"><select className="input" value={edit.status} onChange={(e) => set('status', e.target.value)}>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></Field>
          {hotel.modules.memberships !== false && <Field label="Socio"><select className="input" value={edit.member} onChange={(e) => set('member', e.target.value ? +e.target.value : '')}><option value="">Sin membresía</option>{members.items?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>}
        </div>
        {err && <p className="text-sm text-red-500 font-medium">{err}</p>}
        <div className="flex gap-2"><button className="btn-primary flex-1">Guardar</button>{edit.id && <button type="button" className="btn-ghost" onClick={async () => { await crud('checkins').create({ booking: edit.id, label: edit.guest_name }); setEdit(null); nav('/app/recepcion') }}><QrCode size={16} />Ficha QR</button>}{edit.id && <button type="button" className="btn-danger" onClick={async () => { await b.remove(edit.id).catch(() => {}); setEdit(null) }}><Trash2 size={16} /></button>}</div></form>}</Modal>
    </Page>
  )
}
