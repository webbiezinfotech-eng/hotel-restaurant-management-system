import { useCallback, useEffect, useRef, useState } from 'react'
import api, { errMsg } from './api'

/**
 * useFetch('/path', params) → { data, meta, loading, error, reload, setData }
 * Re-fetches when params change (shallow JSON compare).
 */
export function useFetch(url, params, { enabled = true, interval = 0 } = {}) {
  const [state, setState] = useState({ data: null, meta: null, loading: !!enabled && !!url, error: null })
  const key = JSON.stringify(params || {})
  const seq = useRef(0)

  const load = useCallback(async (silent = false) => {
    if (!url || !enabled) return
    const my = ++seq.current
    if (!silent) setState(s => ({ ...s, loading: true, error: null }))
    try {
      const r = await api.get(url, { params: JSON.parse(key) })
      if (my === seq.current) setState({ data: r.data.data, meta: r.data.meta || null, loading: false, error: null })
    } catch (e) {
      if (my === seq.current) setState(s => ({ ...s, loading: false, error: errMsg(e) }))
    }
  }, [url, key, enabled])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!interval) return
    const t = setInterval(() => { if (!document.hidden) load(true) }, interval)
    return () => clearInterval(t)
  }, [interval, load])

  const setData = useCallback(fn => setState(s => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })), [])
  return { ...state, reload: load, setData }
}

export function useDebounce(value, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t) }, [value, ms])
  return v
}

/** Keyboard shortcut helper: useHotkey('F2', fn) */
export function useHotkey(key, fn, deps = []) {
  useEffect(() => {
    const h = e => {
      if (e.key === key) { e.preventDefault(); fn(e) }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

/* ---- App settings (tax, printing, loyalty …) shared across screens, cached for 60 s ---- */
let settingsCache = null
let settingsAt = 0
let settingsPromise = null
export function loadAppSettings(force = false) {
  if (!force && settingsCache && Date.now() - settingsAt < 60000) return Promise.resolve(settingsCache)
  if (!settingsPromise) {
    settingsPromise = api.get('/settings/app').then(r => { settingsCache = r.data.data || {}; settingsAt = Date.now(); return settingsCache })
      .finally(() => { settingsPromise = null })
  }
  return settingsPromise
}
export function useAppSettings() {
  const [s, setS] = useState(settingsCache || {})
  useEffect(() => { loadAppSettings().then(setS).catch(() => {}) }, [])
  return s
}
