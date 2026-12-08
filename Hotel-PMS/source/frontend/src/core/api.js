import axios from 'axios'
import { APP } from '../app/meta'

export const API_BASE = (window.APP_CONFIG && window.APP_CONFIG.API_BASE) || '/backend'
export const TOKEN_KEY = `${APP.storageKey}_token`
export const USER_KEY = `${APP.storageKey}_user`

const api = axios.create({ baseURL: API_BASE, timeout: 30000 })

api.interceptors.request.use(cfg => {
  const t = localStorage.getItem(TOKEN_KEY)
  if (t) cfg.headers.Authorization = `Bearer ${t}`
  return cfg
})

api.interceptors.response.use(
  r => r,
  err => {
    const status = err.response?.status
    const url = err.config?.url || ''
    if (status === 401 && !url.includes('/auth/login') && !url.includes('/auth/change-password')) {
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
      if (!window.location.pathname.startsWith('/login')) window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

/** Human message from an axios error. */
export const errMsg = (e, fallback = 'Something went wrong.') =>
  e?.response?.data?.message || (e?.code === 'ECONNABORTED' ? 'Server is taking too long. Try again.' : e?.message === 'Network Error' ? 'Cannot reach the server. Check your connection.' : fallback)

/** Full URL for an uploaded file path like "uploads/menu/x.jpg". */
export const fileUrl = p => (!p ? '' : /^(https?:|data:|blob:)/.test(p) ? p : `${API_BASE}/${String(p).replace(/^\/+/, '')}`)

export async function uploadImage(file, folder = 'misc') {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('folder', folder)
  const r = await api.post('/uploads', fd, { timeout: 60000 })
  return r.data.data.path
}

/** Tiny REST helper for resource endpoints. */
export const rest = base => ({
  list: params => api.get(base, { params }).then(r => r.data),
  get: id => api.get(`${base}/${id}`).then(r => r.data.data),
  create: d => api.post(base, d).then(r => r.data),
  update: (id, d) => api.put(`${base}/${id}`, d).then(r => r.data),
  remove: id => api.delete(`${base}/${id}`).then(r => r.data),
})

export default api
