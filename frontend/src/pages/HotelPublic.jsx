import { motion } from 'framer-motion'
import { ArrowLeft, Bed, CalendarCheck, CheckCircle2, MapPin, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Empty, Field, Icon, Modal, Spinner, ThemeToggle, useToast } from '../components/ui'
import { api, money } from '../lib/api'
import { applyBrand, useTheme } from '../lib/theme'

const iso = (d) => d.toISOString().slice(0, 10)
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }
const fmtDay = (s) => new Date(`${s}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })
const ORIGINS = { rumbo: 'Rumbo', viajecitos: 'Viajecitos' }
const visitor = () => { let v = localStorage.getItem('hst-visitor'); if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('hst-visitor', v) } return v }

function BookModal({ room, q, nights, slug, currency, track, onClose }) {
  const toast = useToast()
  const [f, setF] = useState({ guest_name: '', guest_email: '', guest_phone: '', notes: '', website: '', bed: room.available_beds?.[0]?.id || '' })
  const [busy, setBusy] = useState(false), [done, setDone] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    try { setDone(await api(`/api/directory/${slug}/request/`, { method: 'POST', body: { ...f, room: room.id, ...q, ...track } })) }
    catch (x) { toast(x.message, 'err') } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={done ? 'Pedido enviado' : `Reservar ${room.name}`}>
      {done ? (
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center py-4">
          <CheckCircle2 size={48} className="mx-auto text-brand" />
          <p className="font-bold text-lg mt-3">¡Listo, {f.guest_name.split(' ')[0]}!</p>
          <p className="text-sm text-muted mt-1">Tu pedido por {done.nights} noche{done.nights > 1 ? 's' : ''} ({money(done.total, done.currency)}) quedó pendiente. El hotel te confirma por email a {f.guest_email}.</p>
          <button className="btn-primary mt-5" onClick={onClose}>Cerrar</button>
        </motion.div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <p className="text-sm text-muted">Del {fmtDay(q.check_in)} al {fmtDay(q.check_out)} · {nights} noche{nights > 1 ? 's' : ''} · {q.guests} huésped{q.guests > 1 ? 'es' : ''}</p>
          {room.kind === 'dorm' && <Field label="Cama"><select className="input" value={f.bed} onChange={set('bed')}>{room.available_beds.map((b) => <option key={b.id} value={b.id}>{b.label} · {money(b.total, currency)}</option>)}</select></Field>}
          <Field label="Nombre y apellido"><input className="input" required autoComplete="name" value={f.guest_name} onChange={set('guest_name')} /></Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Email"><input className="input" type="email" required autoComplete="email" value={f.guest_email} onChange={set('guest_email')} /></Field>
            <Field label="Teléfono (opcional)"><input className="input" type="tel" autoComplete="tel" value={f.guest_phone} onChange={set('guest_phone')} /></Field></div>
          <Field label="Comentarios (opcional)"><textarea rows={2} className="input" value={f.notes} onChange={set('notes')} placeholder="Horario de llegada, pedidos especiales…" /></Field>
          <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={f.website} onChange={set('website')} />
          <button className="btn-primary w-full" disabled={busy}><CalendarCheck size={16} />{busy ? 'Enviando…' : 'Pedir reserva'}</button>
          <p className="text-xs text-muted text-center">No se cobra nada ahora: el hotel confirma disponibilidad y forma de pago.</p>
        </form>)}
    </Modal>
  )
}

export default function HotelPublic() {
  const { slug } = useParams()
  const [sp] = useSearchParams()
  const track = { origen: sp.get('origen') || 'hostelar', imp: sp.get('imp') || '' }
  const [h, setH] = useState(null), [err, setErr] = useState(false), [book, setBook] = useState(null)
  const [q, setQ] = useState({ check_in: sp.get('desde') || addDays(1), check_out: sp.get('hasta') || addDays(3), guests: Number(sp.get('huespedes')) || 1 }), [av, setAv] = useState(null)
  const { setMode } = useTheme()
  const fetchAv = (params) => api(`/api/directory/${slug}/availability/?${new URLSearchParams(params)}`).then(setAv).catch(() => setAv({ results: [] }))
  useEffect(() => {
    api(`/api/directory/${slug}/`).then((d) => { setH(d); applyBrand(d.brand); if (d.brand.default_theme !== 'system' && !localStorage.getItem('hst-mode-user')) setMode(d.brand.default_theme) }).catch(() => setErr(true))
    api(`/api/directory/${slug}/track/`, { method: 'POST', body: { tipo: 'vista', ...track, visitante: visitor() } }).catch(() => {})
    if (sp.get('desde') && sp.get('hasta')) fetchAv(q)
  }, [slug])
  const search = (e) => { e.preventDefault(); fetchAv(q) }
  const canBook = h?.modules?.bookings !== false
  if (err) return <div className="p-10"><Empty text="Este hotel no existe o no está publicado." /></div>
  if (!h) return <Spinner />
  const cover = h.brand.cover_url ? `url(${h.brand.cover_url})` : `linear-gradient(135deg, rgb(var(--brand)), rgb(var(--accent)))`
  return (
    <div>
      <div className="relative h-72 md:h-96 bg-cover bg-center" style={{ backgroundImage: cover }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
        <div className="absolute top-4 inset-x-4 flex justify-between"><Link to="/hoteles" className="btn glass !py-1.5"><ArrowLeft size={14} />Hoteles</Link><ThemeToggle className="glass" /></div>
        {ORIGINS[track.origen] && <motion.span initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="absolute top-16 left-4 glass text-xs font-semibold px-3 py-1.5 rounded-full text-ink">Recomendado por {ORIGINS[track.origen]}</motion.span>}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="absolute bottom-6 inset-x-0 max-w-5xl mx-auto px-4 text-white flex items-end gap-4">
          {h.brand.logo_url && <img src={h.brand.logo_url} className="w-16 h-16 rounded-app bg-white object-contain p-1" alt="" />}
          <div><h1 className="text-3xl md:text-5xl font-extrabold">{h.name}</h1><p className="opacity-90">{h.tagline}</p>
            <p className="text-sm opacity-80 flex items-center gap-1 mt-1"><MapPin size={13} />{[h.address, h.city].filter(Boolean).join(', ')}</p></div>
        </motion.div>
      </div>
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-12">
        {!!h.gallery?.length && <div className="flex gap-3 overflow-x-auto snap-x pb-2 -mx-4 px-4">{h.gallery.map((u) => <img key={u} src={u} alt="" loading="lazy" className="h-48 md:h-60 rounded-app object-cover snap-start shrink-0" />)}</div>}
        {h.description && <p className="text-muted max-w-3xl">{h.description}</p>}
        <form onSubmit={search} className="card p-4 grid sm:grid-cols-4 gap-3 items-end -mt-8 relative z-10 shadow-xl">
          {[['Llegada', 'check_in', 'date'], ['Salida', 'check_out', 'date'], ['Huéspedes', 'guests', 'number']].map(([l, k, t]) => (
            <label key={k}><span className="label">{l}</span><input className="input" type={t} min={t === 'number' ? 1 : undefined} value={q[k]} onChange={(e) => setQ({ ...q, [k]: e.target.value })} /></label>))}
          <button className="btn-primary">Ver disponibilidad</button>
        </form>
        {av && (
          <section>
            <h2 className="text-xl font-bold mb-3">Disponible del {av.check_in} al {av.check_out}</h2>
            {!av.results.length ? <Empty text="Sin disponibilidad para esas fechas." /> : (
              <div className="grid md:grid-cols-2 gap-4">{av.results.map((r) => (
                <motion.div key={r.id} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="card p-4">
                  <div className="flex justify-between"><h3 className="font-bold">{r.name}</h3><span className="badge">{r.kind === 'dorm' ? `${r.available_beds.length} camas libres` : 'Habitación privada'}</span></div>
                  <p className="text-sm text-muted mt-1">{r.amenities.join(' · ')}</p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <p className="font-bold text-lg">{r.kind === 'dorm' ? `desde ${money(r.available_beds[0].price_per_night, h.currency)}/cama` : money(r.total, h.currency)}<span className="text-xs text-muted font-normal"> {r.kind === 'dorm' ? 'por noche' : `${av.nights} noches`}</span></p>
                    {canBook && <button className="btn-primary !py-2" onClick={() => setBook(r)}>Reservar</button>}</div>
                </motion.div>))}</div>)}
          </section>)}
        {!!h.rooms?.length && <section><h2 className="text-xl font-bold mb-3">Habitaciones</h2>
          <div className="grid md:grid-cols-3 gap-4">{h.rooms.map((r) => (
            <motion.div key={r.id} whileHover={{ y: -4 }} className="card overflow-hidden">
              {(r.photos?.[0] || r.photo_url) ? <img src={r.photos?.[0] || r.photo_url} className="h-32 w-full object-cover" alt="" /> : <div className="h-32 bg-gradient-to-br from-brand/30 to-accent/30 grid place-items-center text-brand"><Bed size={36} /></div>}
              <div className="p-4"><h3 className="font-bold">{r.name}</h3><p className="text-xs text-muted flex gap-3 mt-1"><span className="flex items-center gap-1"><Users size={12} />{r.capacity}</span><span>{r.kind === 'dorm' ? `${r.beds.length} camas` : 'Privada'}</span></p>
                <div className="flex flex-wrap gap-1.5 mt-3">{r.amenities.map((a) => <span key={a.name} className="badge"><Icon name={a.icon} size={12} />{a.name}</span>)}</div>
                <p className="mt-3 font-bold">{money(r.price, h.currency)}<span className="text-xs text-muted font-normal"> / {r.kind === 'dorm' ? 'cama' : 'noche'}</span></p></div>
            </motion.div>))}</div></section>}
        {!!h.services?.length && <section><h2 className="text-xl font-bold mb-3">Servicios</h2>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">{h.services.map((s) => (
            <div key={s.name} className="card p-4 flex gap-3 items-start"><span className="text-brand mt-0.5"><Icon name={s.icon} /></span>
              <div><p className="font-semibold">{s.name}</p><p className="text-xs text-muted">{s.included ? 'Incluido' : s.price ? money(s.price, h.currency) : 'Consultar'}{s.schedule && ` · ${s.schedule}`}</p>
                {!s.available_today && <span className="text-xs text-red-500">No disponible hoy</span>}</div></div>))}</div></section>}
        {!!h.memberships?.length && <section><h2 className="text-xl font-bold mb-3">Membresías</h2>
          <div className="grid md:grid-cols-3 gap-4">{h.memberships.map((m) => (
            <div key={m.name} className="card p-5 border-t-4" style={{ borderTopColor: m.color }}><h3 className="font-bold text-lg">{m.name}</h3><p className="text-sm text-muted">{m.description}</p>
              <p className="text-2xl font-extrabold mt-3">{money(m.price, h.currency)}<span className="text-xs text-muted font-normal">/{m.period === 'annual' ? 'año' : 'mes'}</span></p>
              <ul className="mt-3 text-sm space-y-1">{[...(m.discount_pct ? [`${m.discount_pct}% de descuento en estadías`] : []), ...m.perks].map((p) => <li key={p}>✓ {p}</li>)}</ul></div>))}</div></section>}
      </div>
      {book && av && <BookModal room={book} q={{ check_in: av.check_in, check_out: av.check_out, guests: q.guests }} nights={av.nights} slug={slug} currency={h.currency} track={track} onClose={() => setBook(null)} />}
    </div>
  )
}
