import { Check, Play, Plus, Trash2, Wrench } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Badge, Empty, Field, Modal, Page, Spinner, useToast } from '../../components/ui'
import { crud, hotelApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { addDays, fmtDay, today } from '../../lib/dates'
import { useResource } from '../../lib/hooks'
import { CLEAN } from '../../lib/status'

const KIND = { clean: 'Limpieza', repair: 'Arreglo', other: 'Otra tarea' }

export default function Housekeeping() {
  const tasks = useResource('tasks'), { user } = useAuth(), toast = useToast(), desk = user.role !== 'cleaning'
  const [h, setH] = useState(null), [edit, setEdit] = useState(null), [mine, setMine] = useState(!desk), [err, setErr] = useState('')
  const load = useCallback(() => { hotelApi('/api/housekeeping/').then(setH).catch((e) => toast(e.message, 'err')); tasks.load() }, [tasks.load])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load])
  if (!tasks.items || !h) return <Spinner />
  const mark = async (t, status) => { try { await crud('tasks').update(t.id, { status }); toast({ doing: 'En curso', done: 'Hecha', todo: 'Vuelve a pendiente' }[status]); load() } catch (e) { toast(e.message, 'err') } }
  const save = async (e) => {
    e.preventDefault(); setErr('')
    const u = h.units[edit.unit], body = { kind: edit.kind, title: edit.title, notes: edit.notes, due: edit.due, assignee_id: edit.assignee_id || null, room: u?.room || null, bed: u?.bed || null, block_until: edit.kind === 'repair' && edit.block_until ? edit.block_until : undefined }
    try { await (edit.id ? crud('tasks').update(edit.id, body) : crud('tasks').create(body)); setEdit(null); toast('Tarea guardada'); load() } catch (x) { setErr(x.message) }
  }
  const unit = (t) => [t.room_name, t.bed_label].filter(Boolean).join(' · ')
  const list = tasks.items.filter((t) => !mine || !t.assignee_id || t.assignee_id === user.id)
  const open = (x) => { setErr(''); setEdit({ kind: 'clean', unit: '', title: '', notes: '', due: today(), assignee_id: '', block_until: '', ...x }) }
  const idx = (t) => { const i = h.units.findIndex((u) => u.room === t.room && (u.bed || null) === (t.bed || null)); return i < 0 ? '' : i }
  return (
    <Page title="Limpieza y arreglos" subtitle="Al hacer el check-out, la tarea de limpieza se crea sola" action={desk && <button className="btn-primary" onClick={() => open({})}><Plus size={16} />Nueva tarea</button>}>
      <div className="flex gap-2 mb-3"><button aria-pressed={!mine} className={mine ? 'btn-ghost !py-1.5' : 'btn-primary !py-1.5'} onClick={() => setMine(false)}>Todas</button><button aria-pressed={mine} className={mine ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setMine(true)}>Mías y sin asignar</button></div>
      {!list.length ? <Empty text="No hay tareas. Todo al día." /> : <div className="card divide-y divide-line">{list.map((t) => (
        <div key={t.id} className={`p-3 sm:p-4 flex flex-wrap gap-3 justify-between items-center ${t.status === 'done' ? 'opacity-60' : ''}`}>
          <button disabled={!desk} className="text-left min-w-0 basis-full sm:basis-0 sm:flex-1" onClick={() => open({ ...t, unit: idx(t), assignee_id: t.assignee_id || '' })}><p className="font-semibold flex items-center gap-2">{t.kind === 'repair' && <Wrench size={14} className="shrink-0" />}{t.title || `${KIND[t.kind]} ${unit(t)}`}</p>
            <p className="text-xs text-muted">{[t.title && unit(t), t.due < today() && t.status !== 'done' ? `Atrasada, era para el ${fmtDay(t.due)}` : t.due === today() ? 'Para hoy' : fmtDay(t.due), t.assignee_name || 'Sin asignar', t.blocked_until && t.status !== 'done' && `bloqueada hasta el ${fmtDay(t.blocked_until)}`, t.status === 'done' && `la hizo ${t.done_by}`].filter(Boolean).join(' · ')}</p>{t.notes && <p className="text-sm mt-1">{t.notes}</p>}</button>
          <div className="flex gap-2">{t.status === 'todo' && <button className="btn-ghost" onClick={() => mark(t, 'doing')}><Play size={14} />Empezar</button>}{t.status !== 'done' ? <button className="btn-primary" onClick={() => mark(t, 'done')}><Check size={16} />Hecha</button> : <button className="btn-ghost" onClick={() => mark(t, 'todo')}>Reabrir</button>}</div></div>))}</div>}
      <h2 className="font-bold mt-8 mb-3">Estado de las habitaciones</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">{h.units.map((u, i) => (
        <button key={i} disabled={!desk} onClick={() => open({ unit: i })} className="card p-3 text-left hover:border-brand transition"><p className="font-semibold truncate">{u.label || u.name}</p>{u.label && <p className="text-xs text-muted truncate">{u.name}</p>}
          <div className="flex flex-wrap gap-1 mt-2"><Badge st={CLEAN[u.clean]} />{u.leaves && <span className="badge">Sale hoy</span>}{u.arrives && <span className="badge">Llega hoy</span>}{u.occupied && !u.leaves && <span className="badge !bg-line !text-muted">Ocupada</span>}</div></button>))}</div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar tarea' : 'Nueva tarea'}>{edit && <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-3"><Field label="Tipo"><select className="input" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Dónde"><select className="input" value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })}><option value="">Área común</option>{h.units.map((u, i) => <option key={i} value={i}>{u.name}{u.label && ` · ${u.label}`}</option>)}</select></Field></div>
        <Field label="Qué hay que hacer"><input className="input" required={edit.unit === ''} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder={edit.kind === 'repair' ? 'Ej: arreglar la canilla' : 'Ej: cambiar sábanas'} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Para el"><input type="date" required className="input" value={edit.due} onChange={(e) => setEdit({ ...edit, due: e.target.value })} /></Field>
          <Field label="Quién"><select className="input" value={edit.assignee_id} onChange={(e) => setEdit({ ...edit, assignee_id: e.target.value })}><option value="">Sin asignar</option>{h.team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field></div>
        {edit.kind === 'repair' && edit.unit !== '' && !edit.id && <Field label="Sacar de la venta hasta (opcional)" hint="No se puede reservar hasta ese día. Si terminan antes, se libera sola"><input type="date" className="input" min={addDays(edit.due || today(), 1)} value={edit.block_until} onChange={(e) => setEdit({ ...edit, block_until: e.target.value })} /></Field>}
        <Field label="Notas"><textarea rows={2} className="input" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
        {err && <p role="alert" className="text-sm text-red-500 font-medium">{err}</p>}
        <div className="flex gap-2"><button className="btn-primary flex-1">Guardar tarea</button>{edit.id && <button type="button" className="btn-danger" aria-label="Eliminar tarea" onClick={async () => { await tasks.remove(edit.id).catch(() => {}); setEdit(null); load() }}><Trash2 size={16} /></button>}</div></form>}</Modal>
    </Page>
  )
}
