import { motion } from 'framer-motion'
import { CalendarCheck, CheckCircle2, Clock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, money } from '../lib/api'
import { addDays, fmtDay, fromToday, nights as noches, today } from '../lib/dates'
import { Empty, Field, Modal, useToast } from './ui'

const hour = (s) => new Date(s).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

function BookModal({ room, q, nights, h, track, onClose }) {
  const toast = useToast(), cur = h.currency
  const [f, setF] = useState({ guest_name: '', guest_email: '', guest_phone: '', notes: '', website: '', bed: room.available_beds?.[0]?.id || '' })
  const [busy, setBusy] = useState(false), [done, setDone] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const total = Number(room.kind === 'dorm' ? room.available_beds.find((b) => b.id === +f.bed)?.total : room.total)
  const pct = h.deposit ? (h.deposit.mode === 'full' ? 100 : h.deposit.pct) : 0, now = Math.round((total * pct) / 100)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    try { setDone(await api(`/api/directory/${h.slug}/request/`, { method: 'POST', body: { ...f, room: room.id, ...q, ...track } })) }
    catch (x) { toast(x.message, 'err') } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={!done ? `Reservar ${room.name}` : done.status === 'awaiting' ? 'Falta el pago' : 'Pedido enviado'}>
      {done ? (
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center py-4">
          {done.status === 'awaiting' ? <Clock size={48} className="mx-auto text-brand" /> : <CheckCircle2 size={48} className="mx-auto text-brand" />}
          {done.status === 'awaiting' ? <><p className="font-bold text-lg mt-3">Te guardamos el lugar hasta las {hour(done.hold_until)}</p>
            <p className="text-sm text-muted mt-1">Pagá {money(done.deposit, done.currency)} para confirmar tus {noches(done.nights)}.{Number(done.deposit) < Number(done.total) && ` El resto, ${money(done.total - done.deposit, done.currency)}, lo pagás en el hotel.`}</p>
            {done.pay_url ? <a className="btn-primary mt-5 w-full" href={done.pay_url} target="_top">Pagar con Mercado Pago</a> : <a className="btn-primary mt-5 w-full" href={done.portal} target="_top">Ir a mi reserva para pagar</a>}</>
          : <><p className="font-bold text-lg mt-3">¡Listo, {f.guest_name.split(' ')[0]}!</p><p className="text-sm text-muted mt-1">Tu pedido por {noches(done.nights)} ({money(done.total, done.currency)}) quedó pendiente. El hotel te confirma por email a {f.guest_email}.</p>
            <a className="btn-primary mt-5 w-full" href={done.portal} target="_top">Ver mi reserva</a></>}
        </motion.div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <p className="text-sm text-muted">Del {fmtDay(q.check_in)} al {fmtDay(q.check_out)} · {noches(nights)} · {q.guests} huésped{q.guests > 1 ? 'es' : ''}</p>
          {room.kind === 'dorm' && <Field label="Cama"><select className="input" value={f.bed} onChange={set('bed')}>{room.available_beds.map((b) => <option key={b.id} value={b.id}>{b.label} · {money(b.total, cur)}</option>)}</select></Field>}
          <Field label="Nombre y apellido"><input className="input" required autoComplete="name" value={f.guest_name} onChange={set('guest_name')} /></Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Email"><input className="input" type="email" required autoComplete="email" value={f.guest_email} onChange={set('guest_email')} /></Field>
            <Field label="Teléfono (opcional)"><input className="input" type="tel" autoComplete="tel" value={f.guest_phone} onChange={set('guest_phone')} /></Field></div>
          <Field label="Comentarios (opcional)"><textarea rows={2} className="input" value={f.notes} onChange={set('notes')} placeholder="Horario de llegada, pedidos especiales…" /></Field>
          <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={f.website} onChange={set('website')} />
          <div className="rounded-app bg-bg p-3 text-sm space-y-1"><p className="flex justify-between"><span>Total</span><b>{money(total, cur)}</b></p>{now > 0 && <p className="flex justify-between"><span>Pagás ahora</span><b>{money(now, cur)}</b></p>}</div>
          <button className="btn-primary w-full" disabled={busy}><CalendarCheck size={16} />{busy ? 'Enviando…' : now > 0 ? 'Reservar y pagar' : 'Pedir reserva'}</button>
          <p className="text-xs text-muted text-center">{now > 0 ? 'Se confirma en el momento, al acreditarse el pago.' : 'No se cobra nada ahora: el hotel confirma disponibilidad y forma de pago.'}{h.cancellation_policy && ` ${h.cancellation_policy}`}</p>
        </form>)}
    </Modal>
  )
}

/** Buscador de fechas, resultados y pedido de reserva. Lo usan la página del hotel y el botón para la web propia. */
export default function BookingFlow({ h, track, compact }) {
  const [sp] = useSearchParams()
  const [q, setQ] = useState({ check_in: sp.get('desde') || fromToday(1), check_out: sp.get('hasta') || fromToday(3), guests: Number(sp.get('huespedes')) || 1 })
  const [av, setAv] = useState(null), [book, setBook] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const canBook = h.modules?.bookings !== false
  const search = (e) => { e?.preventDefault(); setBusy(true); setErr(''); return api(`/api/directory/${h.slug}/availability/?${new URLSearchParams(q)}`).then(setAv).catch((x) => { setAv(null); setErr(x.message) }).finally(() => setBusy(false)) }
  useEffect(() => { if (compact || (sp.get('desde') && sp.get('hasta'))) search() }, [h.slug])
  const setIn = (e) => { const v = e.target.value; setQ({ ...q, check_in: v, check_out: v && q.check_out <= v ? addDays(v, 1) : q.check_out }) }
  return (
    <>
      <form onSubmit={search} className={`card p-4 grid gap-3 items-end ${compact ? 'grid-cols-2' : 'sm:grid-cols-4 -mt-8 relative z-10 shadow-xl'}`}>
        <Field label="Llegada"><input className="input" type="date" required min={today()} value={q.check_in} onChange={setIn} /></Field>
        <Field label="Salida"><input className="input" type="date" required min={q.check_in ? addDays(q.check_in, 1) : today()} value={q.check_out} onChange={(e) => setQ({ ...q, check_out: e.target.value })} /></Field>
        <Field label="Huéspedes"><input className="input" type="number" min="1" required value={q.guests} onChange={(e) => setQ({ ...q, guests: e.target.value })} /></Field>
        <button className="btn-primary" disabled={busy}>{busy ? 'Buscando…' : 'Ver disponibilidad'}</button>
      </form>
      {err && <p role="alert" className="text-sm text-red-500 mt-3">{err}</p>}
      {av && (
        <section aria-live="polite" className={compact ? 'mt-4' : ''}>
          <h2 className="text-xl font-bold mb-3">Disponible del {fmtDay(av.check_in)} al {fmtDay(av.check_out)}</h2>
          {!av.results.length && !av.min_stay?.length && <Empty text="Sin disponibilidad para esas fechas. Probá con otras." />}
          <div className={`grid gap-4 ${compact ? '' : 'md:grid-cols-2'}`}>{av.results.map((r) => { const x = r.kind === 'dorm' ? r.available_beds[0] : r; return (
            <motion.div key={r.id} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="card p-4">
              <div className="flex justify-between gap-2"><h3 className="font-bold">{r.name}</h3><span className="badge shrink-0">{r.kind === 'dorm' ? `${r.available_beds.length} camas libres` : 'Habitación privada'}</span></div>
              <p className="text-sm text-muted mt-1">{r.amenities.join(' · ')}</p>
              {x.discount_pct > 0 && <p className="text-xs font-semibold text-green-600 dark:text-green-400 mt-2">{x.discount_pct} % menos por quedarte {noches(av.nights)}</p>}
              <div className="mt-3 flex items-end justify-between gap-3">
                <p className="font-bold text-lg">{x.discount_pct > 0 && <s className="text-sm text-muted font-normal mr-1">{money(x.subtotal, h.currency)}</s>}{money(x.total, h.currency)}<span className="text-xs text-muted font-normal block">{noches(av.nights)}{r.kind === 'dorm' && ', por cama'} · {money(x.price_per_night, h.currency)} por noche</span></p>
                {canBook && <button className="btn-primary !py-2" onClick={() => setBook(r)}>Reservar</button>}</div>
            </motion.div>) })}
            {av.min_stay?.map((r) => <div key={r.id} className="card p-4 opacity-80"><h3 className="font-bold">{r.name}</h3><p className="text-sm text-muted mt-1">Para esas fechas se reserva desde {noches(r.min_nights)}.</p><button className="btn-ghost !py-1.5 mt-3" onClick={() => { const n = { ...q, check_in: av.check_in, check_out: addDays(av.check_in, r.min_nights) }; setQ(n); setBusy(true); api(`/api/directory/${h.slug}/availability/?${new URLSearchParams(n)}`).then(setAv).catch((e) => setErr(e.message)).finally(() => setBusy(false)) }}>Ver {noches(r.min_nights)}</button></div>)}</div>
        </section>)}
      {book && av && <BookModal room={book} q={{ check_in: av.check_in, check_out: av.check_out, guests: q.guests }} nights={av.nights} h={h} track={track} onClose={() => { setBook(null); search() }} />}
    </>
  )
}
