import { Copy, KeyRound, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Empty, Field, Page, Spinner, useToast } from '../../components/ui'
import { crud, getHotelSlug } from '../../lib/api'
import { useResource } from '../../lib/hooks'

export default function ApiPage() {
  const keys = useResource('api-keys'), toast = useToast()
  const [name, setName] = useState(''), [fresh, setFresh] = useState(null)
  if (!keys.items) return <Spinner />
  const slug = getHotelSlug(), origin = location.origin
  const create = async (e) => { e.preventDefault(); const r = await crud('api-keys').create({ name }); setFresh(r.key); setName(''); keys.load() }
  const copy = (t) => { navigator.clipboard?.writeText(t); toast('Copiado') }
  const ex = `curl -H "X-API-Key: ${fresh || 'TU_CLAVE'}" \\\n  "${origin}/api/h/${slug}/public/availability/?check_in=2027-01-10&check_out=2027-01-12&guests=2"`
  return (
    <Page title="API pública" subtitle="Compartí tu disponibilidad con quien publique tu hotel">
      <form onSubmit={create} className="card p-4 flex gap-3 items-end mb-4"><div className="flex-1"><Field label="Nueva clave (ej: Booking, Web propia)"><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></Field></div><button className="btn-primary"><Plus size={16} />Crear</button></form>
      {fresh && <div className="card p-4 mb-4 border-brand"><p className="text-sm font-semibold mb-2">Copiá tu clave ahora: no se vuelve a mostrar.</p>
        <div className="flex gap-2"><code className="input !font-mono break-all">{fresh}</code><button className="btn-ghost" onClick={() => copy(fresh)} aria-label="Copiar"><Copy size={16} /></button></div></div>}
      {!keys.items.length ? <Empty text="No hay claves." /> : <div className="card divide-y divide-line mb-8">{keys.items.map((k) => (
        <div key={k.id} className="p-3 flex justify-between items-center text-sm"><span className="flex items-center gap-2"><KeyRound size={16} className="text-brand" /><b>{k.name}</b><code className="text-muted">{k.prefix}…</code></span>
          <span className="flex items-center gap-3 text-xs text-muted">{k.last_used_at ? `Usada ${new Date(k.last_used_at).toLocaleDateString('es-AR')}` : 'Sin uso'}
            <button className={k.is_active ? 'badge' : 'badge !bg-red-500/15 !text-red-500'} onClick={() => keys.update(k.id, { is_active: !k.is_active })}>{k.is_active ? 'Activa' : 'Revocada'}</button>
            <button onClick={() => keys.remove(k.id)} aria-label="Eliminar"><Trash2 size={14} className="text-red-500" /></button></span></div>))}</div>}
      <h2 className="font-bold mb-2">Endpoints</h2>
      <div className="card p-4 text-sm space-y-2 font-mono overflow-x-auto">
        <p><b className="text-brand">GET</b> /api/h/{slug}/public/hotel/ <span className="text-muted font-sans">— perfil, habitaciones, camas, servicios, membresías</span></p>
        <p><b className="text-brand">GET</b> /api/h/{slug}/public/availability/?check_in&check_out&guests <span className="text-muted font-sans">— libres</span></p>
        <p><b className="text-brand">GET</b> /api/directory/ · /api/directory/{slug}/ <span className="text-muted font-sans">— sin clave</span></p></div>
      <div className="card p-4 mt-3 relative"><button className="absolute top-2 right-2 btn-ghost !p-1.5" onClick={() => copy(ex)} aria-label="Copiar"><Copy size={14} /></button><pre className="text-xs overflow-x-auto font-mono text-muted">{ex}</pre></div>
    </Page>
  )
}
