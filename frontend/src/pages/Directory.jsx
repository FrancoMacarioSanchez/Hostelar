import { motion } from 'framer-motion'
import { MapPin, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, Spinner, ThemeToggle } from '../components/ui'
import { api } from '../lib/api'

export default function Directory() {
  const [q, setQ] = useState(''), [list, setList] = useState(null)
  useEffect(() => { const t = setTimeout(() => api(`/api/directory/?q=${encodeURIComponent(q)}`).then(setList).catch(() => setList([])), 250); return () => clearTimeout(t) }, [q])
  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <div className="flex justify-between items-center mb-8"><Link to="/" className="flex items-center gap-2 font-extrabold text-lg"><img src="/icon.svg" className="w-7 h-7" alt="" />Hostelar</Link><ThemeToggle /></div>
      <h1 className="text-4xl font-extrabold mb-2">Hoteles y hostels</h1>
      <p className="text-muted mb-6">Alojamientos que gestionan su disponibilidad con Hostelar.</p>
      <div className="relative max-w-md mb-8"><Search size={16} className="absolute left-3 top-3.5 text-muted" /><input className="input !pl-9" placeholder="Buscar por nombre…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!list ? <Spinner /> : !list.length ? <Empty text="No hay hoteles publicados todavía." /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {list.map((h, i) => (
            <motion.div key={h.slug} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} whileHover={{ y: -6 }}>
              <Link to={`/hotel/${h.slug}`} className="card block overflow-hidden group">
                <div className="h-36 bg-cover bg-center" style={{ backgroundImage: h.brand.cover_url ? `url(${h.brand.cover_url})` : `linear-gradient(135deg, ${h.brand.primary_color}, ${h.brand.accent_color})` }} />
                <div className="p-4"><h2 className="font-bold group-hover:text-brand transition">{h.name}</h2>
                  <p className="text-sm text-muted flex items-center gap-1"><MapPin size={13} />{[h.city, h.country].filter(Boolean).join(', ') || '—'}</p>
                  <p className="text-sm mt-2 text-muted line-clamp-2">{h.tagline}</p></div>
              </Link>
            </motion.div>))}
        </div>)}
    </div>
  )
}
