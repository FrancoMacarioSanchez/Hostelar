import { motion } from 'framer-motion'

export function Kpi({ label, value, hint, i }) {
  return <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="card p-4"><p className="text-xs font-semibold text-muted uppercase">{label}</p><p className="text-2xl font-extrabold mt-1">{value}</p>{hint && <p className="text-xs text-muted mt-0.5">{hint}</p>}</motion.div>
}

export function Bars({ data, pick, fmt, color = 'from-brand to-accent' }) {
  const max = Math.max(...data.map(pick), 1)
  return (
    <div className="flex items-end gap-px h-36" role="img" aria-label="Gráfico de barras diario">{data.map((d, i) => (
      <div key={d.date} className="flex-1 h-full flex items-end" title={`${d.date}: ${fmt(pick(d))}`}>
        <motion.div initial={{ height: 0 }} animate={{ height: `${(pick(d) / max) * 100}%` }} transition={{ delay: Math.min(i * 0.008, 0.5) }} className={`w-full bg-gradient-to-t ${color} rounded-t-sm min-h-[2px]`} />
      </div>))}</div>
  )
}

export function Rank({ rows, name, val, fmt }) {
  const max = Math.max(...rows.map(val), 1)
  if (!rows.length) return <p className="text-sm text-muted">Sin datos en el período.</p>
  return <ul className="space-y-2.5">{rows.map((r) => (
    <li key={name(r)}><div className="flex justify-between text-sm"><span className="truncate">{name(r)}</span><b>{fmt(val(r))}</b></div>
      <div className="h-1.5 bg-line rounded-full mt-1 overflow-hidden"><motion.div initial={{ width: 0 }} animate={{ width: `${(val(r) / max) * 100}%` }} className="h-full bg-brand rounded-full" /></div></li>))}</ul>
}
