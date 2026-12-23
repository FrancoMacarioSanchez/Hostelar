import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Empty, Field, Modal, Page, Spinner, Toggle, useToast } from '../../components/ui'
import { crud, hotelApi, money } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { fmtShort } from '../../lib/dates'
import { useResource } from '../../lib/hooks'

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const blank = { name: '', room: '', start: '', end: '', weekdays: [], mode: 'price', price: '', adjust_pct: '', min_nights: '', priority: 1, is_active: true }
const QUICK = [['Temporada alta', { name: 'Temporada alta', mode: 'pct', adjust_pct: 30 }], ['Fin de semana', { name: 'Fin de semana', mode: 'pct', adjust_pct: 15, weekdays: [4, 5], priority: 2 }], ['Feriado largo', { name: 'Feriado largo', mode: 'pct', adjust_pct: 40, min_nights: 3, priority: 3 }]]

export default function Rates() {
  const rates = useResource('rates'), rooms = useResource('rooms'), { hotel, setHotel } = useAuth(), toast = useToast()
  const [edit, setEdit] = useState(null), [err, setErr] = useState(''), [disc, setDisc] = useState(hotel.stay_discounts || [])
  if (!rates.items || !rooms.items) return <Spinner />
  const open = (x) => { setErr(''); setEdit({ ...blank, ...x, mode: x.mode || (x.price != null && x.price !== '' ? 'price' : x.adjust_pct != null ? 'pct' : 'none') }) }
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault(); setErr('')
    const n = (v) => (v === '' || v == null ? null : v), { id, mode, room_name, ...f } = edit
    const body = { ...f, room: n(f.room), start: n(f.start), end: n(f.end), min_nights: n(f.min_nights), price: mode === 'price' ? n(f.price) : null, adjust_pct: mode === 'pct' ? n(f.adjust_pct) : null }
    try { await (id ? crud('rates').update(id, body) : crud('rates').create(body)); toast('Tarifa guardada'); rates.load(); setEdit(null) } catch (x) { setErr(x.message) }
  }
  const saveDisc = async (e) => { e.preventDefault(); try { setHotel(await hotelApi('/api/settings/', { method: 'PATCH', body: { stay_discounts: disc } })); toast('Descuentos guardados') } catch (x) { toast(x.message, 'err') } }
  const what = (r) => [r.price != null ? `${money(r.price, hotel.currency)} por noche` : r.adjust_pct != null ? `${r.adjust_pct > 0 ? '+' : ''}${r.adjust_pct} %` : null, r.min_nights && `mínimo ${r.min_nights} noches`].filter(Boolean).join(' · ')
  const when = (r) => [r.start && r.end ? `${fmtShort(r.start)} al ${fmtShort(r.end)}` : r.start ? `desde el ${fmtShort(r.start)}` : r.end ? `hasta el ${fmtShort(r.end)}` : 'Todo el año', r.weekdays.length ? r.weekdays.map((x) => DAYS[x]).join(', ') : null, r.room_name || 'todas las habitaciones'].filter(Boolean).join(' · ')
  return (
    <Page title="Tarifas" subtitle="Precios por temporada, fin de semana y estadía. Lo que ya está reservado no cambia" action={<button className="btn-primary" onClick={() => open(blank)}><Plus size={16} />Nueva tarifa</button>}>
      <div className="flex flex-wrap gap-2 mb-4 items-center"><span className="text-sm text-muted">Empezá con:</span>{QUICK.map(([l, x]) => <button key={l} className="btn-ghost !py-1.5" onClick={() => open({ ...x, price: '' })}>{l}</button>)}</div>
      {!rates.items.length ? <Empty text="Sin tarifas especiales: se cobra el precio de cada habitación." /> : <div className="card divide-y divide-line">{rates.items.map((r) => (
        <button key={r.id} onClick={() => open(r)} className={`w-full text-left p-3 sm:p-4 flex flex-wrap gap-2 justify-between items-center hover:bg-brand/5 transition ${!r.is_active && 'opacity-50'}`}>
          <div><p className="font-semibold">{r.name}{!r.is_active && ' (pausada)'}</p><p className="text-xs text-muted">{when(r)}</p></div><span className="font-bold text-sm">{what(r)}</span></button>))}</div>}
      <form onSubmit={saveDisc} className="card p-5 mt-6 max-w-xl"><h2 className="font-bold">Descuento por quedarse más</h2><p className="text-sm text-muted mb-3">Se aplica solo cuando la estadía llega a esa cantidad de noches.</p>
        <div className="space-y-2">{disc.map((x, i) => <div key={i} className="flex items-end gap-2"><Field label="Noches"><input type="number" min="2" required className="input" value={x.nights} onChange={(e) => setDisc(disc.map((y, j) => (j === i ? { ...y, nights: e.target.value } : y)))} /></Field><Field label="Descuento %"><input type="number" min="1" max="90" required className="input" value={x.pct} onChange={(e) => setDisc(disc.map((y, j) => (j === i ? { ...y, pct: e.target.value } : y)))} /></Field><button type="button" className="btn-danger" aria-label="Quitar descuento" onClick={() => setDisc(disc.filter((_, j) => j !== i))}><Trash2 size={16} /></button></div>)}</div>
        <div className="flex gap-2 mt-3">{disc.length < 6 && <button type="button" className="btn-ghost" onClick={() => setDisc([...disc, { nights: disc.length ? 28 : 7, pct: 10 }])}><Plus size={14} />Agregar</button>}<button className="btn-primary">Guardar descuentos</button></div></form>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar tarifa' : 'Nueva tarifa'}>{edit && <form onSubmit={save} className="space-y-3">
        <Field label="Nombre"><input className="input" required value={edit.name} onChange={set('name')} placeholder="Ej: Verano" /></Field>
        <Field label="Se aplica a"><select className="input" value={edit.room || ''} onChange={set('room')}><option value="">Todas las habitaciones</option>{rooms.items.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Desde (opcional)"><input type="date" className="input" value={edit.start || ''} onChange={set('start')} /></Field><Field label="Última noche (opcional)"><input type="date" className="input" value={edit.end || ''} onChange={set('end')} /></Field></div>
        <div><span className="label">Noches de la semana</span><div className="flex flex-wrap gap-1.5">{DAYS.map((l, i) => { const on = edit.weekdays.includes(i); return <button type="button" key={l} aria-pressed={on} onClick={() => setEdit({ ...edit, weekdays: on ? edit.weekdays.filter((x) => x !== i) : [...edit.weekdays, i] })} className={on ? 'btn-primary !px-3 !py-1.5' : 'btn-ghost !px-3 !py-1.5'}>{l}</button> })}</div><span className="text-xs text-muted">Sin marcar ninguna: todas.</span></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Precio"><select className="input" value={edit.mode} onChange={set('mode')}><option value="price">Precio fijo por noche</option><option value="pct">Ajuste en %</option><option value="none">No cambia</option></select></Field>
          {edit.mode === 'price' && <Field label="Por noche"><input type="number" min="0" step="0.01" required className="input" value={edit.price ?? ''} onChange={set('price')} /></Field>}
          {edit.mode === 'pct' && <Field label="Ajuste %" hint="30 sube, -20 baja"><input type="number" min="-90" max="900" required className="input" value={edit.adjust_pct ?? ''} onChange={set('adjust_pct')} /></Field>}
          <Field label="Estadía mínima (noches)"><input type="number" min="1" max="60" className="input" value={edit.min_nights ?? ''} onChange={set('min_nights')} /></Field>
          <Field label="Prioridad" hint="Si se pisan dos, gana la más alta"><input type="number" min="1" max="99" className="input" value={edit.priority} onChange={set('priority')} /></Field></div>
        <Toggle checked={edit.is_active} onChange={(v) => setEdit({ ...edit, is_active: v })} label="Activa" />
        {err && <p role="alert" className="text-sm text-red-500 font-medium">{err}</p>}
        <div className="flex gap-2"><button className="btn-primary flex-1">Guardar tarifa</button>{edit.id && <button type="button" className="btn-danger" aria-label="Eliminar tarifa" onClick={async () => { await rates.remove(edit.id).catch(() => {}); setEdit(null) }}><Trash2 size={16} /></button>}</div></form>}</Modal>
    </Page>
  )
}
