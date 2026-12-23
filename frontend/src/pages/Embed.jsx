import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import BookingFlow from '../components/BookingFlow'
import { Empty, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { applyBrand } from '../lib/theme'

/** Reservas sin el resto de la página: es lo que abre el botón pegado en la web del hotel y el link directo. */
export default function Embed() {
  const { slug } = useParams(), [h, setH] = useState(null), [err, setErr] = useState(false)
  useEffect(() => { api(`/api/directory/${slug}/`).then((d) => { setH(d); applyBrand(d.brand); document.title = `Reservar en ${d.name}` }).catch(() => setErr(true)) }, [slug])
  if (err) return <div className="p-6"><Empty text="Este hotel no está recibiendo reservas online." /></div>
  if (!h) return <Spinner />
  return (
    <div className="max-w-lg mx-auto p-4">
      <div className="flex items-center gap-3 mb-4 pr-12">{h.brand.logo_url && <img src={h.brand.logo_url} className="w-10 h-10 rounded-app object-contain" alt="" />}<div><h1 className="font-extrabold leading-tight">{h.name}</h1><p className="text-xs text-muted">{[h.address, h.city].filter(Boolean).join(', ')}</p></div></div>
      <BookingFlow h={h} track={{ widget: true }} compact />
      <p className="text-xs text-muted text-center mt-6">Reservas con <a href="/" target="_blank" rel="noreferrer" className="font-semibold">Hostelar</a></p>
    </div>
  )
}
