const BASE = import.meta.env.VITE_API || ''
let token = localStorage.getItem('hst-token')
let refresh = localStorage.getItem('hst-refresh')
export const getHotelSlug = () => localStorage.getItem('hst-hotel')

export function setSession(s) {
  if (!s) { ['hst-token', 'hst-refresh', 'hst-hotel'].forEach((k) => localStorage.removeItem(k)); token = refresh = null; return }
  token = s.access; refresh = s.refresh
  localStorage.setItem('hst-token', token); localStorage.setItem('hst-refresh', refresh)
  if (s.user?.hotel) localStorage.setItem('hst-hotel', s.user.hotel)
}

async function raw(path, opts = {}) {
  const form = opts.body instanceof FormData
  const headers = { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...opts.headers }
  return fetch(BASE + path, { ...opts, headers, body: opts.body ? (form ? opts.body : JSON.stringify(opts.body)) : undefined })
}

export async function api(path, opts = {}) {
  let r = await raw(path, opts)
  if (r.status === 401 && refresh) {
    const rr = await raw('/api/auth/refresh/', { method: 'POST', body: { refresh } })
    if (rr.ok) { token = (await rr.json()).access; localStorage.setItem('hst-token', token); r = await raw(path, opts) }
    else { setSession(null); location.href = '/login' }
  }
  if (r.status === 204) return null
  const data = await r.json().catch(() => null)
  if (!r.ok) { const e = new Error(data?.detail || Object.values(data?.errors || data || {}).flat().join(' ') || 'Error'); e.data = data; throw e }
  return data
}

// API del hotel logueado: /api/h/<slug>/...
export const hotelApi = (path, opts) => api(`/api/h/${getHotelSlug()}${path.replace(/^\/api/, "")}`, opts)
export const crud = (res) => ({
  list: (q = '') => hotelApi(`/api/${res}/${q}`),
  create: (b) => hotelApi(`/api/${res}/`, { method: 'POST', body: b }),
  update: (id, b) => hotelApi(`/api/${res}/${id}/`, { method: 'PATCH', body: b }),
  remove: (id) => hotelApi(`/api/${res}/${id}/`, { method: 'DELETE' }),
})
export const money = (v, cur = 'ARS') => new Intl.NumberFormat('es-AR', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(Number(v || 0))

export async function uploadImage(file) {
  const fd = new FormData(); fd.append('file', file)
  const r = await hotelApi('/uploads/', { method: 'POST', body: fd })
  return r.url
}
