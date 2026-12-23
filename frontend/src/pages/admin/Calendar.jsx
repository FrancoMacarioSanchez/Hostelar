import { ChevronLeft, ChevronRight, Lock, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import BookingModal from '../../components/BookingModal'
import { Empty, Field, Modal, Page, Spinner, useToast } from '../../components/ui'
import { crud, hotelApi, money } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { addDays, diff, fmtShort, parse, today } from '../../lib/dates'
import { BOOKING } from '../../lib/status'

const W = 52, H = 44, DAYS = 28
const BAR = { awaiting: 'bg-amber-500/70 text-white border-dashed border-2 border-amber-700', pending: 'bg-amber-500 text-white', confirmed: 'bg-brand text-white', checked_in: 'bg-green-600 text-white', checked_out: 'bg-muted/60 text-white' }
const same = (u, x) => u.room === x.room && (u.bed || null) === (x.bed || null)
const short = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : n || '')

export default function Calendar() {
  const { hotel } = useAuth(), toast = useToast()
  const [from, setFrom] = useState(addDays(today(), -2)), [d, setD] = useState(null)
  const [edit, setEdit] = useState(null), [block, setBlock] = useState(null), [err, setErr] = useState('')
  const [drag, setDrag] = useState(null), dragRef = useRef(null), grid = useRef(null), skipClick = useRef(false)
  const load = useCallback(() => hotelApi(`/api/calendar/?from=${from}&days=${DAYS}`).then(setD).catch((e) => toast(e.message, 'err')), [from])
  useEffect(() => { load() }, [load])
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(from, i)), [from])

  const patch = async (b, to, undo) => {
    const before = { room: b.room, bed: b.bed, from: b.from, to: b.to }
    setD((x) => ({ ...x, bookings: x.bookings.map((y) => (y.id === b.id ? { ...y, ...to } : y)) }))
    try {
      const r = await crud('bookings').update(b.id, { room: to.room, bed: to.bed || null, check_in: to.from, check_out: to.to })
      toast(undo ? 'Volvió a su lugar' : `${b.guest}: ${r.room_name}${r.bed_label ? ` · ${r.bed_label}` : ''}, ${fmtShort(to.from)} al ${fmtShort(to.to)}. Total ${money(r.total, hotel.currency)}`, 'ok', undo ? undefined : { label: 'Deshacer', run: () => patch({ ...b, ...to }, before, true) })
    } catch (e) { toast(e.message, 'err') }
    load()
  }

  // Arrastrar: con mouse al mover; con el dedo, dejando apretado (si no, desplaza el calendario)
  const start = (e, b, row) => {
    if (e.button || ['checked_out', 'awaiting'].includes(b.status)) return
    skipClick.current = false
    const s = { b, row, x: e.clientX, y: e.clientY, sl: grid.current.scrollLeft, on: false, touch: e.pointerType === 'touch' }
    dragRef.current = s
    if (s.touch) s.timer = setTimeout(() => { s.on = true; navigator.vibrate?.(20); setDrag({ id: b.id, dx: 0, dy: 0 }) }, 350)
  }
  useEffect(() => {
    const calc = (s, e) => ({ dx: Math.round((e.clientX - s.x + grid.current.scrollLeft - s.sl) / W), dy: Math.round((e.clientY - s.y) / H) })
    const move = (e) => {
      const s = dragRef.current
      if (!s) return
      if (!s.on) {
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return
        if (s.touch) { clearTimeout(s.timer); dragRef.current = null; return }
        s.on = true
      }
      const box = grid.current.getBoundingClientRect()
      if (e.clientX > box.right - 40) grid.current.scrollLeft += 12
      else if (e.clientX < box.left + 180) grid.current.scrollLeft -= 12
      setDrag({ id: s.b.id, ...calc(s, e) })
    }
    const end = (e) => {
      const s = dragRef.current
      if (!s) return
      clearTimeout(s.timer); dragRef.current = null; setDrag(null)
      if (!s.on || e.type === 'pointercancel') return
      skipClick.current = true
      const { dx, dy } = calc(s, e), u = d.units[Math.max(0, Math.min(d.units.length - 1, s.row + dy))]
      if (dx || !same(u, s.b)) patch(s.b, { room: u.room, bed: u.bed, from: addDays(s.b.from, dx), to: addDays(s.b.to, dx) })
    }
    const key = (e) => { if (e.key === 'Escape' && dragRef.current) { clearTimeout(dragRef.current.timer); dragRef.current = null; setDrag(null) } }
    const hold = (e) => { if (dragRef.current?.on) e.preventDefault() }
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('keydown', key)
    document.addEventListener('touchmove', hold, { passive: false })
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); removeEventListener('keydown', key); document.removeEventListener('touchmove', hold) }
  }, [d])

  if (!d) return <Spinner />
  const open = async (b) => { if (skipClick.current) { skipClick.current = false; return } setEdit(await crud('bookings').list(`${b.id}/`)) }
  const bar = (x, row, a, b) => {
    const s = Math.max(diff(from, a), -1), e = Math.min(diff(from, b), DAYS)
    return { left: s * W + W / 2 + 2, width: (e - s) * W - 4, top: 5, height: H - 10 }
  }
  const saveBlock = async (e) => {
    e.preventDefault(); setErr('')
    const u = d.units[block.unit], body = { room: u.room, bed: u.bed, start: block.start, end: block.end, reason: block.reason }
    try { await (block.id ? crud('blocks').update(block.id, body) : crud('blocks').create(body)); setBlock(null); toast('Fechas bloqueadas'); load() } catch (x) { setErr(x.message) }
  }
  const unblock = async () => { await crud('blocks').remove(block.id).catch((x) => toast(x.message, 'err')); setBlock(null); toast('Fechas liberadas'); load() }
  const conflicts = d.blocks.filter((b) => b.conflict)
  const taken = (u, x) => d.bookings.some((b) => same(u, b) && b.from <= x && x <= b.to) || d.blocks.some((b) => b.room === u.room && (!b.bed || b.bed === u.bed) && b.start <= x && x <= b.end)
  const add = (u, day) => setEdit({ room: u.room, bed: u.bed, check_in: day, check_out: addDays(day, 1) })
  return (
    <Page title="Calendario" subtitle="Arrastrá una reserva para cambiarla de fecha o de habitación" action={
      <div className="flex gap-2 flex-wrap"><button className="btn-ghost" disabled={!d.units.length} onClick={() => { setErr(''); setBlock({ unit: 0, start: today(), end: addDays(today(), 1), reason: '' }) }}><Lock size={16} />Bloquear fechas</button>
        <button className="btn-primary" disabled={!d.units.length} onClick={() => add(d.units[0], today())}><Plus size={16} />Nueva reserva</button></div>}>
      {!!conflicts.length && <div role="alert" className="card border-red-500/50 p-4 mb-4 text-sm"><b className="text-red-500">Hay fechas vendidas dos veces.</b> {conflicts.map((c) => `${d.units.find((u) => same(u, c))?.name || 'Habitación'}: ${c.reason}, ${fmtShort(c.start)} al ${fmtShort(c.end)}`).join('. ')}. Mové una de las dos reservas.</div>}
      <div className="flex items-center gap-2 mb-3">
        <button className="btn-ghost !px-3" aria-label="Dos semanas antes" onClick={() => setFrom(addDays(from, -14))}><ChevronLeft size={16} /></button>
        <button className="btn-ghost" onClick={() => setFrom(addDays(today(), -2))}>Hoy</button>
        <button className="btn-ghost !px-3" aria-label="Dos semanas después" onClick={() => setFrom(addDays(from, 14))}><ChevronRight size={16} /></button>
        <input type="date" aria-label="Ir a una fecha" className="input !w-auto" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />
      </div>
      {!d.units.length ? <Empty text="Cargá tus habitaciones para ver el calendario." /> : (
        <div ref={grid} className="card overflow-auto max-h-[70vh] select-none" style={{ overscrollBehavior: 'contain' }}>
          <div style={{ width: 150 + DAYS * W }} className="relative">
            <div className="flex sticky top-0 z-20 bg-surface border-b border-line">
              <div className="w-[150px] shrink-0 sticky left-0 z-10 bg-surface border-r border-line" />
              {days.map((x) => { const dt = parse(x), we = [0, 6].includes(dt.getDay()); return (
                <div key={x} style={{ width: W }} className={`shrink-0 text-center py-1.5 text-xs ${x === today() ? 'text-brand font-extrabold' : we ? 'text-ink font-semibold' : 'text-muted'}`}>
                  <span className="block text-[10px] uppercase">{x === today() ? 'hoy' : dt.toLocaleDateString('es-AR', { weekday: 'short' })}</span>{dt.getDate()}{(dt.getDate() === 1 || x === from) && <span className="text-[10px]"> {dt.toLocaleDateString('es-AR', { month: 'short' })}</span>}</div>) })}
            </div>
            {d.units.map((u, row) => (
              <div key={`${u.room}-${u.bed}`} className="flex border-b border-line last:border-0" style={{ height: H }}>
                <div className="w-[150px] shrink-0 sticky left-0 z-10 bg-surface border-r border-line px-3 flex items-center gap-2 text-sm">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${{ clean: 'bg-green-500', dirty: 'bg-amber-500', cleaning: 'bg-brand' }[u.clean]}`} title={{ clean: 'Limpia', dirty: 'Para limpiar', cleaning: 'Limpiando' }[u.clean]} />
                  <span className="min-w-0"><span className="block truncate font-semibold leading-tight">{u.label || u.name}</span>{u.label && <span className="block truncate text-[11px] text-muted leading-tight">{u.name}</span>}</span></div>
                <div className="relative">
                  <div className="flex">{days.map((x, i) => <button key={x} tabIndex={-1} aria-label={`Reservar ${u.name} ${u.label} el ${fmtShort(x)}`} onClick={() => add(u, x)} style={{ width: W, height: H }} className={`shrink-0 text-[10px] text-muted/70 hover:bg-brand/10 border-r border-line/50 ${x === today() ? 'bg-brand/5' : [0, 6].includes(parse(x).getDay()) ? 'bg-line/20' : ''}`}>{taken(u, x) ? '' : short(u.prices[i])}</button>)}</div>
                  {d.blocks.filter((b) => same(u, b) || (u.bed && b.room === u.room && !b.bed)).map((b) => (
                    <button key={`b${b.id}`} onClick={() => { if (b.source !== 'ical') { setErr(''); setBlock({ ...b, unit: row }) } else toast(`Reservado en ${b.reason}. Se cambia desde ese canal.`) }} style={{ ...bar(b, row, b.start, b.end), backgroundImage: 'repeating-linear-gradient(45deg, rgb(var(--muted)/.35) 0 6px, rgb(var(--muted)/.2) 6px 12px)' }}
                      className={`absolute rounded-md px-2 text-xs font-semibold text-left truncate bg-surface text-ink ${b.conflict ? 'ring-2 ring-red-500' : ''}`}>{b.reason || 'Bloqueada'}</button>))}
                  {d.bookings.filter((b) => same(u, b)).map((b) => { const on = drag?.id === b.id, p = bar(b, row, b.from, b.to); return (
                    <button key={b.id} onPointerDown={(e) => start(e, b, row)} onClick={() => open(b)} title={`${b.guest} · ${BOOKING[b.status][0]} · ${money(b.total, hotel.currency)}`}
                      style={{ ...p, transform: on ? `translate(${drag.dx * W}px, ${drag.dy * H}px)` : undefined, zIndex: on ? 15 : 1 }}
                      className={`absolute rounded-md px-2 text-xs font-semibold text-left truncate ${BAR[b.status]} ${on ? 'shadow-xl opacity-90 cursor-grabbing ring-2 ring-ink' : 'cursor-grab'}`}>{b.guest}</button>) })}
                </div>
              </div>))}
          </div>
        </div>)}
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-muted">{Object.entries(BAR).map(([k, c]) => <span key={k} className="flex items-center gap-1.5"><span className={`w-3 h-3 rounded-sm ${c.split(' ')[0]}`} />{BOOKING[k][0]}</span>)}<span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-muted/30" />Bloqueada u otro canal</span></div>
      <BookingModal value={edit} onClose={() => setEdit(null)} onSaved={load} />
      <Modal open={!!block} onClose={() => setBlock(null)} title={block?.id ? 'Fechas bloqueadas' : 'Bloquear fechas'}>{block && <form onSubmit={saveBlock} className="space-y-3">
        <Field label="Habitación o cama"><select className="input" value={block.unit} onChange={(e) => setBlock({ ...block, unit: +e.target.value })}>{d.units.map((u, i) => <option key={i} value={i}>{u.name}{u.label && ` · ${u.label}`}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Desde"><input type="date" required className="input" value={block.start} onChange={(e) => setBlock({ ...block, start: e.target.value })} /></Field><Field label="Se libera el"><input type="date" required className="input" min={addDays(block.start || today(), 1)} value={block.end} onChange={(e) => setBlock({ ...block, end: e.target.value })} /></Field></div>
        <Field label="Motivo"><input className="input" value={block.reason} onChange={(e) => setBlock({ ...block, reason: e.target.value })} placeholder="Ej: pintura, uso propio" /></Field>
        {err && <p role="alert" className="text-sm text-red-500 font-medium">{err}</p>}
        <div className="flex gap-2"><button className="btn-primary flex-1">{block.id ? 'Guardar cambios' : 'Bloquear'}</button>{block.id && <button type="button" className="btn-danger" onClick={unblock}>Liberar fechas</button>}</div></form>}</Modal>
    </Page>
  )
}
