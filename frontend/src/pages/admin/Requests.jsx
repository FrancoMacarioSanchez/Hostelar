import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { Empty, Field, Modal, Page, Spinner, useToast } from '../../components/ui'
import { hotelApi } from '../../lib/api'
import { fmtTime } from '../../lib/dates'
import { useResource } from '../../lib/hooks'

const ST = { accepted: 'Aceptado', rejected: 'Rechazado' }

export default function Requests() {
  const r = useResource('requests'), toast = useToast(), [ans, setAns] = useState(null)
  if (!r.items) return <Spinner />
  const send = async (e) => { e.preventDefault(); try { await hotelApi(`/api/requests/${ans.id}/answer/`, { method: 'POST', body: ans }); toast('Respuesta enviada'); setAns(null) } catch (x) { toast(x.message, 'err') } r.load() }
  const Item = ({ x }) => (
    <div className="p-3 sm:p-4 flex flex-wrap gap-3 justify-between items-center"><div><p className="font-semibold">{x.quantity > 1 && `${x.quantity} × `}{x.name}</p><p className="text-xs text-muted">{x.guest_name} · {x.unit} · {fmtTime(x.created_at)}</p>{x.note && <p className="text-sm mt-1">«{x.note}»</p>}{x.reply && <p className="text-xs text-muted mt-1">Respondiste: {x.reply}</p>}</div>
      {x.status === 'new' ? <div className="flex gap-2"><button className="btn-primary" onClick={() => setAns({ id: x.id, name: x.name, accept: true, reply: '' })}><Check size={16} />Aceptar</button><button className="btn-ghost" onClick={() => setAns({ id: x.id, name: x.name, accept: false, reply: '' })}><X size={16} />Rechazar</button></div> : <span className="badge">{ST[x.status]}</span>}</div>)
  const fresh = r.items.filter((x) => x.status === 'new'), old = r.items.filter((x) => x.status !== 'new')
  return (
    <Page title="Pedidos" subtitle="Lo que piden los huéspedes desde su link. Al aceptar, si tiene precio, va a la cuenta">
      {!fresh.length ? <Empty text="No hay pedidos sin responder." /> : <div className="card divide-y divide-line">{fresh.map((x) => <Item key={x.id} x={x} />)}</div>}
      {!!old.length && <><h2 className="font-bold mt-8 mb-3">Respondidos</h2><div className="card divide-y divide-line">{old.slice(0, 40).map((x) => <Item key={x.id} x={x} />)}</div></>}
      <Modal open={!!ans} onClose={() => setAns(null)} title={ans?.accept ? `Aceptar ${ans?.name}` : `Rechazar ${ans?.name}`}>{ans && <form onSubmit={send} className="space-y-3"><Field label="Mensaje para el huésped (opcional)"><input autoFocus className="input" maxLength={200} value={ans.reply} onChange={(e) => setAns({ ...ans, reply: e.target.value })} placeholder={ans.accept ? 'Ej: te lo llevamos a las 18' : 'Ej: hoy no tenemos lugar'} /></Field><button className="btn-primary w-full">{ans.accept ? 'Aceptar pedido' : 'Rechazar pedido'}</button></form>}</Modal>
    </Page>
  )
}
