import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { uploadImage } from '../lib/api'
import { useToast } from './ui'

/** Subida de una imagen (o varias con `multiple`). Guarda la URL devuelta por el servidor. */
export function ImageUpload({ value, onChange, label = 'Subir imagen', aspect = 'aspect-video', round }) {
  const ref = useRef(), [busy, setBusy] = useState(false), toast = useToast()
  const pick = async (e) => {
    const f = e.target.files[0]; e.target.value = ''
    if (!f) return
    setBusy(true)
    try { onChange(await uploadImage(f)) } catch (x) { toast(x.message, 'err') } finally { setBusy(false) }
  }
  return (
    <div>
      <div className={`relative ${aspect} ${round ? 'rounded-full w-24' : 'w-full'} border-2 border-dashed border-line rounded-app overflow-hidden bg-bg grid place-items-center group`}>
        {value ? <img src={value} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <span className="text-muted text-xs flex flex-col items-center gap-1"><ImagePlus size={22} />{label}</span>}
        {busy && <div className="absolute inset-0 bg-black/40 grid place-items-center text-white"><Loader2 className="animate-spin" /></div>}
        <button type="button" onClick={() => ref.current.click()} className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-black/40 text-white text-xs font-semibold transition" aria-label={label}>{value ? 'Cambiar' : 'Elegir'}</button>
        {!value && <button type="button" onClick={() => ref.current.click()} className="absolute inset-0" aria-label={label} />}
      </div>
      {value && <button type="button" onClick={() => onChange('')} className="text-xs text-red-500 mt-1 flex items-center gap-1"><Trash2 size={12} />Quitar</button>}
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={pick} />
    </div>
  )
}

export function GalleryUpload({ value = [], onChange, max = 12 }) {
  const ref = useRef(), [busy, setBusy] = useState(false), toast = useToast()
  const add = async (e) => {
    const files = [...e.target.files].slice(0, max - value.length); e.target.value = ''
    setBusy(true)
    try { const urls = []; for (const f of files) urls.push(await uploadImage(f)); onChange([...value, ...urls]) } catch (x) { toast(x.message, 'err') } finally { setBusy(false) }
  }
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
      {value.map((u, i) => (
        <div key={u} className="relative aspect-square rounded-app overflow-hidden group">
          <img src={u} alt="" className="w-full h-full object-cover" />
          <button type="button" onClick={() => onChange(value.filter((x) => x !== u))} aria-label="Quitar" className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 focus:opacity-100"><Trash2 size={12} /></button>
          {i === 0 && <span className="absolute bottom-1 left-1 badge !bg-black/60 !text-white">Principal</span>}
        </div>))}
      {value.length < max && <button type="button" onClick={() => ref.current.click()} className="aspect-square rounded-app border-2 border-dashed border-line grid place-items-center text-muted hover:border-brand hover:text-brand transition">{busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}</button>}
      <input ref={ref} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={add} />
    </div>
  )
}
