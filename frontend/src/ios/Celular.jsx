import { useEffect, useState } from 'react'

// Ícono del sprite de iconos.svg (se incluye una vez en la página).
export const Ic = ({ n }) => <svg className="ic" aria-hidden="true"><use href={`#i-${n}`} /></svg>

export function Celular({ children, pestanas, activa, alCambiar, etiqueta }) {
  const leer = () => new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
  const [hora, setHora] = useState(leer)
  useEffect(() => { const t = setInterval(() => setHora(leer()), 20000); return () => clearInterval(t) }, [])
  return (
    <div className="celu"><div className="vista">
      <span className="isla" aria-hidden="true" />
      <div className="estado" aria-hidden="true"><span className="num">{hora}</span><span><Ic n="cell-signal-full" /><Ic n="wifi-high" /><Ic n="battery-full" /></span></div>
      {children}
      {pestanas && <div className="ptabs vidrio" role="tablist" aria-label={etiqueta}>
        {pestanas.map(([k, icono, texto]) => <button key={k} type="button" role="tab" aria-selected={activa === k} onClick={() => alCambiar(k)}><Ic n={icono} />{texto}</button>)}
      </div>}
      <span className="inicio" />
    </div></div>
  )
}
