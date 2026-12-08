import { useCallback, useEffect, useState } from 'react'
import { crud } from './api'
import { useToast } from '../components/ui'

export function useResource(res, query = '') {
  const [items, setItems] = useState(null)
  const toast = useToast()
  const api = crud(res)
  const load = useCallback(() => api.list(query).then(setItems).catch((e) => toast(e.message, 'err')), [res, query])
  useEffect(() => { load() }, [load])
  const wrap = (fn, ok) => async (...a) => { try { const r = await fn(...a); await load(); toast(ok); return r } catch (e) { toast(e.message, 'err'); throw e } }
  return { items, load, create: wrap(api.create, 'Guardado'), update: wrap(api.update, 'Guardado'), remove: wrap(api.remove, 'Eliminado') }
}
