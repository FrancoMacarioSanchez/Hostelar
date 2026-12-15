import { motion } from 'framer-motion'
import { MapPin, Search, Sparkles, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, Spinner, ThemeToggle } from '../components/ui'
import { api, money } from '../lib/api'

// Con ciudad se usa la búsqueda de ViajAR (destacados con publicidad primero); sin ciudad, el directorio completo.
const fromDirectory = (h) => ({ id: h.slug, nombre: h.name, ciudad: [h.city, h.country].filter(Boolean).join(', '), descripcion_corta: h.tagline,
  foto: h.brand.cover_url, grad: `linear-gradient(135deg, ${h.brand.primary_color}, ${h.brand.accent_color})`, url: `/hotel/${h.slug}`, estrellas: h.stars })
const localUrl = (u) => { try { const x = new URL(u, location.origin); return x.pathname + x.search } catch { return u } }

function HotelCard({ h, i }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.05, 0.4) }} whileHover={{ y: -6 }}>
      <Link to={localUrl(h.url)} className={`card block overflow-hidden group h-full ${h.patrocinado ? 'ring-2 ring-accent/60' : ''}`}>
        <div className="h-40 bg-cover bg-center relative overflow-hidden">
          <div className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-105" style={{ backgroundImage: h.foto ? `url(${h.foto})` : h.grad || 'linear-gradient(135deg, rgb(var(--brand)), rgb(var(--accent)))' }} />
          {h.patrocinado && <span className="absolute top-3 left-3 inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-accent text-white shadow"><Sparkles size={12} />{h.etiqueta || 'Destacado'}</span>}
        </div>
        <div className="p-4">
          <div className="flex justify-between gap-2"><h2 className="font-bold group-hover:text-brand transition">{h.nombre}</h2>
            {h.estrellas > 0 && <span className="flex text-accent shrink-0" aria-label={`${h.estrellas} estrellas`}>{Array.from({ length: h.estrellas }, (_, k) => <Star key={k} size={12} fill="currentColor" />)}</span>}</div>
          <p className="text-sm text-muted flex items-center gap-1"><MapPin size={13} />{h.ciudad || '—'}</p>
          {h.descripcion_corta && <p className="text-sm mt-2 text-muted line-clamp-2">{h.descripcion_corta}</p>}
          <div className="flex items-center justify-between mt-3">
            {h.promocion ? <span className="badge">{h.promocion}</span> : <span />}
            {h.precio_desde != null && <span className="text-sm"><span className="text-muted">desde </span><b>{money(h.precio_desde, h.moneda)}</b></span>}
          </div>
        </div>
      </Link>
    </motion.div>
  )
}

export default function Directory() {
  const [q, setQ] = useState(''), [city, setCity] = useState(''), [list, setList] = useState(null)
  useEffect(() => {
    setList(null)
    const t = setTimeout(() => {
      const req = city.trim()
        ? api(`/api/viajar/v1/hoteles/?ciudad=${encodeURIComponent(city.trim())}&origen=hostelar&limite=20`).then((d) => d.resultados)
        : api('/api/directory/').then((d) => d.map(fromDirectory))
      req.then((rows) => setList(q ? rows.filter((h) => h.nombre.toLowerCase().includes(q.toLowerCase())) : rows)).catch(() => setList([]))
    }, 500)
    return () => clearTimeout(t)
  }, [q, city])
  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <div className="flex justify-between items-center mb-8"><Link to="/" className="flex items-center gap-2 font-extrabold text-lg"><img src="/icon.svg" className="w-7 h-7" alt="" />Hostelar</Link><ThemeToggle /></div>
      <h1 className="text-4xl font-extrabold mb-2">Hoteles y hostels</h1>
      <p className="text-muted mb-6">Buscá por ciudad y reservá directo con el alojamiento.</p>
      <div className="grid sm:grid-cols-2 gap-3 max-w-2xl mb-8">
        <label className="relative"><span className="sr-only">Ciudad</span><MapPin size={16} className="absolute left-3 top-3.5 text-muted" /><input className="input !pl-9" placeholder="¿A qué ciudad vas?" value={city} onChange={(e) => setCity(e.target.value)} /></label>
        <label className="relative"><span className="sr-only">Nombre</span><Search size={16} className="absolute left-3 top-3.5 text-muted" /><input className="input !pl-9" placeholder="Buscar por nombre…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      {!list ? <Spinner /> : !list.length ? <Empty text={city ? `Todavía no hay alojamientos en «${city}».` : 'No hay hoteles publicados todavía.'} /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">{list.map((h, i) => <HotelCard key={h.id} h={h} i={i} />)}</div>)}
    </div>
  )
}
