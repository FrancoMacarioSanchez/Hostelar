import { FileText, MessageCircle, Plus, QrCode, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { crud, hotelApi, money } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fmtTime, nights } from '../lib/dates'
import { BOOKING, METHODS, VAT } from '../lib/status'
import { Badge, Copy, Field, Modal, Spinner, useToast } from './ui'

const Row = ({ children }) => <li className="py-2 flex items-center justify-between gap-3 text-sm">{children}</li>
const INV = { authorized: 'bg-green-500/15 text-green-600 dark:text-green-400', pending: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', sending: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', rejected: 'bg-red-500/15 text-red-500', error: 'bg-red-500/15 text-red-500' }

/** Consumos, pagos y factura de una reserva. */
function Account({ id, cur }) {
  const toast = useToast()
  const [a, setA] = useState(null), [services, setServices] = useState([]), [form, setForm] = useState(null), [busy, setBusy] = useState(false)
  useEffect(() => { hotelApi(`/api/bookings/${id}/account/`).then(setA).catch((e) => toast(e.message, 'err')); crud('services').list().then(setServices).catch(() => {}) }, [id])
  if (!a) return <Spinner />
  const m = (v) => money(v, cur)
  const call = async (path, opts, ok) => {
    setBusy(true)
    try { const r = await hotelApi(path, opts); if (r?.booking) setA(r); if (ok) toast(ok); setForm(null); return r } catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }
  const post = (sub, body, ok) => call(`/api/bookings/${id}/${sub}/`, { method: 'POST', body }, ok)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const live = a.invoices.find((k) => k.kind === 'F' && k.status === 'authorized' && !a.invoices.some((n) => n.kind === 'NC' && n.status === 'authorized' && n.id > k.id))
  const openPdf = async (k) => { const w = window.open('', '_blank'); const r = await call(`/api/invoices/${k.id}/`); if (r?.url && w) w.location = r.url; else w?.close() }
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[['Total', a.total], ['Pagado', a.paid], [a.balance < 0 ? 'A favor' : 'Falta pagar', Math.abs(a.balance)]].map(([l, v], i) => <div key={l} className={`rounded-app p-3 ${i === 2 && a.balance > 0 ? 'bg-brand/10' : 'bg-bg'}`}><p className="text-xs text-muted">{l}</p><p className="font-extrabold text-lg">{m(v)}</p></div>)}
      </div>
      <section><div className="flex items-center justify-between"><h3 className="font-bold">Consumos</h3><button className="btn-ghost !py-1.5" onClick={() => setForm({ t: 'charge', service: '', description: '', quantity: 1, unit_price: '' })}><Plus size={14} />Cargar consumo</button></div>
        {form?.t === 'charge' && <form className="card p-3 my-2 space-y-3" onSubmit={(e) => { e.preventDefault(); post('charges', { service: form.service || null, description: form.description, quantity: form.quantity, unit_price: form.unit_price }, 'Consumo cargado') }}>
          <Field label="Servicio"><select className="input" value={form.service} onChange={(e) => { const s = services.find((x) => x.id === +e.target.value); setForm({ ...form, service: s?.id || '', description: s?.name || '', unit_price: s?.price ?? '' }) }}><option value="">Otro consumo</option>{services.filter((s) => !s.included).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="Detalle"><input className="input" required value={form.description} onChange={set('description')} placeholder="Ej: 2 cervezas" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Cantidad"><input type="number" min="1" className="input" value={form.quantity} onChange={set('quantity')} /></Field><Field label="Precio por unidad"><input type="number" min="0" step="0.01" required className="input" value={form.unit_price} onChange={set('unit_price')} /></Field></div>
          <div className="flex gap-2"><button className="btn-primary flex-1" disabled={busy}>Cargar a la cuenta</button><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button></div></form>}
        <ul className="divide-y divide-line"><Row><span>Alojamiento, {nights(a.nights)}</span><b>{m(a.lodging)}</b></Row>
          {a.charges_list.map((c) => <Row key={c.id}><span>{c.quantity > 1 && `${c.quantity} × `}{c.description}</span><span className="flex items-center gap-2"><b>{m(c.total)}</b><button aria-label={`Quitar ${c.description}`} className="p-2 -m-1 text-red-500" disabled={busy} onClick={() => call(`/api/bookings/${id}/charges/${c.id}/`, { method: 'DELETE' }, 'Consumo quitado')}><Trash2 size={14} /></button></span></Row>)}</ul></section>
      <section><div className="flex items-center justify-between"><h3 className="font-bold">Pagos</h3><button className="btn-ghost !py-1.5" onClick={() => setForm({ t: 'pay', amount: a.balance > 0 ? Number(a.balance) : '', method: 'cash', note: '', back: false })}><Plus size={14} />Registrar pago</button></div>
        {form?.t === 'pay' && <form className="card p-3 my-2 space-y-3" onSubmit={(e) => { e.preventDefault(); post('payments', { amount: form.back ? -form.amount : form.amount, method: form.method, note: form.note }, form.back ? 'Devolución registrada' : 'Pago registrado') }}>
          <div className="grid grid-cols-2 gap-3"><Field label="Monto"><input type="number" min="0.01" step="0.01" required className="input" value={form.amount} onChange={set('amount')} /></Field>
            <Field label="Medio"><select className="input" value={form.method} onChange={set('method')}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field></div>
          <Field label="Nota (opcional)"><input className="input" value={form.note} onChange={set('note')} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[rgb(var(--brand))]" checked={form.back} onChange={(e) => setForm({ ...form, back: e.target.checked })} />Es una devolución de plata al huésped</label>
          <div className="flex gap-2"><button className="btn-primary flex-1" disabled={busy}>{form.back ? 'Registrar devolución' : 'Registrar pago'}</button><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button></div></form>}
        {!a.payments.length ? <p className="text-sm text-muted py-2">Todavía no pagó nada.</p> : <ul className="divide-y divide-line">{a.payments.map((p) => <Row key={p.id}><span className={p.status === 'void' ? 'line-through text-muted' : ''}>{p.amount < 0 ? 'Devolución, ' : ''}{p.method_label}<span className="block text-xs text-muted">{fmtTime(p.created_at)}{p.created_by && p.created_by !== p.method_label && ` · ${p.created_by}`}{p.note && ` · ${p.note}`}</span></span>
          <span className="flex items-center gap-2">{p.status !== 'ok' && <span className="badge">{p.status_label}</span>}<b>{m(p.amount)}</b>
            {p.status === 'to_refund' && <button className="btn-ghost !py-1" onClick={() => call(`/api/bookings/${id}/payments/${p.id}/`, { method: 'PATCH', body: { status: 'refunded' } }, 'Marcado como devuelto')}>Ya lo devolví</button>}
            {p.status === 'ok' && p.method !== 'mercadopago' && <button className="btn-ghost !py-1" disabled={busy} onClick={() => call(`/api/bookings/${id}/payments/${p.id}/`, { method: 'PATCH', body: { status: 'void' } }, 'Pago anulado')}>Anular</button>}</span></Row>)}</ul>}</section>
      <section><div className="flex items-center justify-between"><h3 className="font-bold">Factura</h3>{a.can_invoice && !live && a.total > 0 && !['cancelled', 'awaiting'].includes(a.status) && <button className="btn-ghost !py-1.5" onClick={() => setForm({ t: 'inv', ...a.receiver })}><FileText size={14} />Facturar {m(a.total)}</button>}</div>
        {!a.can_invoice && <p className="text-sm text-muted py-2">Para facturar desde acá, vinculá tu empresa de FacturAR en Cobros.</p>}
        {form?.t === 'inv' && <form className="card p-3 my-2 space-y-3" onSubmit={(e) => { e.preventDefault(); post('invoice', { receiver: { documento: form.documento, nombre: form.nombre, condicion_iva: form.condicion_iva } }).then((r) => r && toast(r.invoice.status === 'authorized' ? 'Factura emitida' : r.invoice.error || 'Quedó en proceso', r.invoice.status === 'authorized' ? 'ok' : 'err')) }}>
          <div className="grid grid-cols-2 gap-3"><Field label="DNI o CUIT" hint="Vacío: consumidor final"><input className="input" inputMode="numeric" value={form.documento} onChange={set('documento')} /></Field>
            <Field label="Condición frente al IVA"><select className="input" value={form.condicion_iva} onChange={set('condicion_iva')}>{VAT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field></div>
          <Field label="Nombre o razón social"><input className="input" value={form.nombre} onChange={set('nombre')} /></Field>
          <div className="flex gap-2"><button className="btn-primary flex-1" disabled={busy}>{busy ? 'Emitiendo…' : `Emitir factura por ${m(a.total)}`}</button><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button></div></form>}
        <ul className="divide-y divide-line">{a.invoices.map((k) => <Row key={k.id}><span>{k.name} {k.number}<span className="block text-xs text-muted">{k.error || (k.cae && `CAE ${k.cae}`)}</span></span><span className="flex items-center gap-2"><Badge st={[k.status_label, INV[k.status] || '']} />{k.status === 'authorized' && <button className="btn-ghost !py-1" disabled={busy} onClick={() => openPdf(k)}>PDF</button>}
          {live?.id === k.id && (form?.t === 'nc' ? <button className="btn-danger !py-1" disabled={busy} onClick={() => call(`/api/invoices/${k.id}/`, { method: 'POST' }, 'Nota de crédito emitida')}>Sí, anular la factura</button> : <button className="btn-ghost !py-1" onClick={() => setForm({ t: 'nc' })}>Nota de crédito</button>)}</span></Row>)}</ul></section>
      <section><h3 className="font-bold mb-2">Contacto</h3>
        <div className="flex flex-wrap gap-2">{a.whatsapp.map((w) => <a key={w.label} className="btn-ghost" href={w.url} target="_blank" rel="noreferrer"><MessageCircle size={14} />{w.label}</a>)}<Copy text={a.portal_url} label="Copiar link del huésped" /></div>
        {!a.whatsapp.length && <p className="text-xs text-muted mt-2">Cargá su teléfono con código de área para escribirle por WhatsApp.</p>}
        {!!a.messages.length && <ul className="divide-y divide-line mt-2">{a.messages.map((x) => <Row key={x.id}><span>{x.subject}<span className="block text-xs text-muted">{fmtTime(x.at)}</span></span><span className="text-xs text-muted shrink-0">{x.status_label}{x.status === 'error' && <button className="text-brand font-semibold ml-2" onClick={() => post('resend', {}, 'Se vuelve a mandar en unos minutos')}>Reintentar</button>}</span></Row>)}</ul>}</section>
    </div>
  )
}

/** Alta y edición de una reserva, con su cuenta. `value` es la reserva (o los datos iniciales de una nueva). */
export default function BookingModal({ value, onClose, onSaved, tab: first = 'data' }) {
  const { hotel } = useAuth(), nav = useNavigate(), toast = useToast()
  const [edit, setEdit] = useState(null), [err, setErr] = useState(''), [tab, setTab] = useState(first), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false)
  const [res, setRes] = useState({ rooms: [], members: [], guests: [] })
  useEffect(() => {
    setErr(''); setTab(first); setAsk(false)
    setEdit(value && { guest_name: '', guest_email: '', guest_phone: '', guests: 1, status: 'confirmed', source: 'manual', notes: '', ...value, bed: value.bed || '', member: value.member || '', guest: value.guest || '', manual_total: value.manual_total ?? '' })
    if (value) Promise.all(['rooms', 'members', 'guests'].map((r) => crud(r).list().catch(() => []))).then(([rooms, members, guests]) => setRes({ rooms, members, guests }))
  }, [value])
  if (!edit) return <Modal open={false} onClose={onClose} />
  const set = (k, v) => setEdit({ ...edit, [k]: v })
  const room = res.rooms.find((r) => r.id === +edit.room)
  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true)
    const { id, room_name, bed_label, total, created_at, deposit, hold_until, cancel_reason, companions, ...body } = edit
    body.bed = room?.kind === 'dorm' ? body.bed || null : null
    for (const k of ['member', 'guest', 'manual_total']) body[k] = body[k] === '' ? null : body[k]
    try { await (id ? crud('bookings').update(id, body) : crud('bookings').create(body)); toast('Reserva guardada'); onSaved?.(); onClose() } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const remove = async () => { try { await crud('bookings').remove(edit.id); toast('Reserva eliminada'); onSaved?.(); onClose() } catch (x) { setErr(x.message); setAsk(false) } }
  return (
    <Modal open onClose={() => { if (edit.id) onSaved?.(); onClose() }} title={edit.id ? edit.guest_name || 'Reserva' : 'Nueva reserva'} wide>
      {edit.id && <div role="tablist" className="flex gap-2 mb-4 items-center">{[['data', 'Datos'], ['account', 'Cuenta']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={tab === k ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'}>{l}</button>)}<span className="ml-auto"><Badge st={BOOKING[edit.status]} /></span></div>}
      {tab === 'account' ? <Account id={edit.id} cur={hotel.currency} /> : <form onSubmit={save} className="space-y-3">
        <Field label="Huésped guardado (opcional)"><select className="input" value={edit.guest} onChange={(e) => set('guest', e.target.value ? +e.target.value : '')}><option value="">Nuevo / sin ficha</option>{res.guests.map((g) => <option key={g.id} value={g.id}>{g.full_name} {g.doc_number && `· ${g.doc_number}`}</option>)}</select></Field>
        <Field label="Nombre en la reserva"><input className="input" required={!edit.guest} value={edit.guest_name} onChange={(e) => set('guest_name', e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Email"><input type="email" className="input" value={edit.guest_email} onChange={(e) => set('guest_email', e.target.value)} /></Field>
          <Field label="Teléfono"><input type="tel" className="input" value={edit.guest_phone} onChange={(e) => set('guest_phone', e.target.value)} /></Field>
          <Field label="Llegada"><input type="date" required className="input" value={edit.check_in} onChange={(e) => set('check_in', e.target.value)} /></Field>
          <Field label="Salida"><input type="date" required className="input" value={edit.check_out} onChange={(e) => set('check_out', e.target.value)} /></Field>
          <Field label="Habitación"><select className="input" value={edit.room} onChange={(e) => setEdit({ ...edit, room: +e.target.value, bed: '' })}>{res.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
          {room?.kind === 'dorm' && <Field label="Cama"><select className="input" required value={edit.bed} onChange={(e) => set('bed', +e.target.value)}><option value="">Elegir…</option>{room.beds.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>}
          <Field label="Huéspedes"><input type="number" min="1" className="input" value={edit.guests} onChange={(e) => set('guests', +e.target.value)} /></Field>
          <Field label="Estado"><select className="input" value={edit.status} onChange={(e) => set('status', e.target.value)}>{Object.entries(BOOKING).filter(([k]) => k !== 'awaiting' || edit.status === 'awaiting').map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></Field>
          {hotel.modules.memberships !== false && <Field label="Socio"><select className="input" value={edit.member} onChange={(e) => set('member', e.target.value ? +e.target.value : '')}><option value="">Sin membresía</option>{res.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>}
          <Field label="Precio acordado" hint="Vacío: se calcula con tus tarifas"><input type="number" min="0" step="0.01" className="input" value={edit.manual_total} onChange={(e) => set('manual_total', e.target.value)} /></Field>
        </div>
        <Field label="Notas"><textarea rows={2} className="input" value={edit.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
        {edit.cancel_reason && <p className="text-sm text-muted">{edit.cancel_reason}.</p>}
        {err && <p role="alert" className="text-sm text-red-500 font-medium">{err}</p>}
        <div className="flex flex-wrap gap-2"><button className="btn-primary flex-1" disabled={busy}>{busy ? 'Guardando…' : edit.id ? 'Guardar cambios' : 'Crear reserva'}</button>
          {edit.id && <button type="button" className="btn-ghost" onClick={async () => { await crud('checkins').create({ booking: edit.id, label: edit.guest_name }); onClose(); nav('/app/recepcion') }}><QrCode size={16} />Ficha QR</button>}
          {edit.id && (ask ? <button type="button" className="btn-danger" onClick={remove}>Sí, eliminar</button> : <button type="button" className="btn-danger" aria-label="Eliminar reserva" onClick={() => setAsk(true)}><Trash2 size={16} /></button>)}</div></form>}
    </Modal>
  )
}
