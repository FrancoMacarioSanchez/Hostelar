import { useState } from 'react'
import { Empty, Field, Modal, Page, Spinner, Stars, useToast } from '../../components/ui'
import { hotelApi } from '../../lib/api'
import { fmtDay } from '../../lib/dates'
import { useResource } from '../../lib/hooks'

export default function Reviews() {
  const r = useResource('reviews'), toast = useToast(), [ans, setAns] = useState(null)
  if (!r.items) return <Spinner />
  const n = r.items.length, avg = n ? r.items.reduce((t, x) => t + x.rating, 0) / n : 0
  const send = async (e) => { e.preventDefault(); try { await hotelApi(`/api/reviews/${ans.id}/reply/`, { method: 'POST', body: { reply: ans.reply } }); toast('Respuesta publicada'); setAns(null) } catch (x) { toast(x.message, 'err') } r.load() }
  return (
    <Page title="Reseñas" subtitle="Solo puede opinar quien se alojó. Se ven en tu página, en Rumbo y en Viajecitos">
      {!n ? <Empty text="Todavía no hay reseñas. Al hacer el check-out, el huésped recibe un mail con el link para opinar." /> : <>
        <div className="card p-5 mb-4 flex items-center gap-4"><p className="text-4xl font-extrabold">{avg.toLocaleString('es-AR', { maximumFractionDigits: 1 })}</p><div><Stars value={avg} /><p className="text-sm text-muted">{n} reseña{n > 1 ? 's' : ''}</p></div></div>
        <div className="card divide-y divide-line">{r.items.map((x) => (
          <article key={x.id} className="p-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{x.author} <span className="text-xs text-muted font-normal">{x.unit} · {fmtDay(x.created_at.slice(0, 10))}</span></p><Stars value={x.rating} size={15} /></div>
            {x.text && <p className="text-sm mt-2 whitespace-pre-line">{x.text}</p>}{x.reply && <p className="text-sm mt-3 border-l-2 border-brand pl-3 whitespace-pre-line"><b>Tu respuesta:</b> {x.reply}</p>}
            <button className="btn-ghost !py-1.5 mt-3" onClick={() => setAns({ id: x.id, reply: x.reply })}>{x.reply ? 'Editar respuesta' : 'Responder'}</button></article>))}</div></>}
      <Modal open={!!ans} onClose={() => setAns(null)} title="Responder reseña">{ans && <form onSubmit={send} className="space-y-3"><Field label="Tu respuesta" hint="La ve todo el que entra a tu página"><textarea autoFocus rows={4} maxLength={1000} className="input" value={ans.reply} onChange={(e) => setAns({ ...ans, reply: e.target.value })} /></Field><button className="btn-primary w-full">Publicar respuesta</button></form>}</Modal>
    </Page>
  )
}
