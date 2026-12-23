import { motion } from 'framer-motion'
import { ArrowLeft, Bed, MapPin, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import BookingFlow from '../components/BookingFlow'
import { Empty, Icon, Spinner, Stars, ThemeToggle } from '../components/ui'
import { api, money } from '../lib/api'
import { fmtDay } from '../lib/dates'
import { applyBrand, useTheme } from '../lib/theme'

const ORIGINS = { rumbo: 'Rumbo', viajecitos: 'Viajecitos' }
const visitor = () => { let v = localStorage.getItem('hst-visitor'); if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('hst-visitor', v) } return v }

export default function HotelPublic() {
  const { slug } = useParams()
  const [sp] = useSearchParams()
  const track = { origen: sp.get('origen') || 'hostelar', imp: sp.get('imp') || '' }
  const [h, setH] = useState(null), [err, setErr] = useState(false)
  const { setMode } = useTheme()
  useEffect(() => {
    api(`/api/directory/${slug}/`).then((d) => { setH(d); applyBrand(d.brand); if (d.brand.default_theme !== 'system' && !localStorage.getItem('hst-mode-user')) setMode(d.brand.default_theme) }).catch(() => setErr(true))
    api(`/api/directory/${slug}/track/`, { method: 'POST', body: { tipo: 'vista', ...track, visitante: visitor() } }).catch(() => {})
  }, [slug])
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
            <p className="text-sm opacity-80 flex items-center gap-1 mt-1"><MapPin size={13} />{[h.address, h.city].filter(Boolean).join(', ')}</p>
            {h.reviews_count > 0 && <a href="#resenas" className="text-sm font-semibold flex items-center gap-1.5 mt-1"><Stars value={h.rating} size={15} />{Number(h.rating).toLocaleString('es-AR', { maximumFractionDigits: 1 })} ({h.reviews_count})</a>}</div>
        </motion.div>
      </div>
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-12">
        {!!h.gallery?.length && <div className="flex gap-3 overflow-x-auto snap-x pb-2 -mx-4 px-4">{h.gallery.map((u) => <img key={u} src={u} alt="" loading="lazy" className="h-48 md:h-60 rounded-app object-cover snap-start shrink-0" />)}</div>}
        {h.description && <p className="text-muted max-w-3xl">{h.description}</p>}
        <BookingFlow h={h} track={track} />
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
        {!!h.reviews?.length && <section id="resenas"><h2 className="text-xl font-bold mb-1">Reseñas</h2><p className="text-sm text-muted mb-3">Solo opina quien se alojó.</p>
          <div className="grid md:grid-cols-2 gap-4">{h.reviews.map((r, i) => <article key={i} className="card p-4"><div className="flex justify-between items-center gap-2"><p className="font-semibold">{r.author}</p><Stars value={r.rating} size={15} /></div><p className="text-xs text-muted">{fmtDay(r.date)}</p>{r.text && <p className="text-sm mt-2 whitespace-pre-line">{r.text}</p>}{r.reply && <p className="text-sm mt-3 border-l-2 border-brand pl-3 whitespace-pre-line"><b>{h.name}:</b> {r.reply}</p>}</article>)}</div></section>}
        {!!h.memberships?.length && <section><h2 className="text-xl font-bold mb-3">Membresías</h2>
          <div className="grid md:grid-cols-3 gap-4">{h.memberships.map((m) => (
            <div key={m.name} className="card p-5 border-t-4" style={{ borderTopColor: m.color }}><h3 className="font-bold text-lg">{m.name}</h3><p className="text-sm text-muted">{m.description}</p>
              <p className="text-2xl font-extrabold mt-3">{money(m.price, h.currency)}<span className="text-xs text-muted font-normal">/{m.period === 'annual' ? 'año' : 'mes'}</span></p>
              <ul className="mt-3 text-sm space-y-1">{[...(m.discount_pct ? [`${m.discount_pct}% de descuento en estadías`] : []), ...m.perks].map((p) => <li key={p}>✓ {p}</li>)}</ul></div>))}</div></section>}
      </div>
    </div>
  )
}
