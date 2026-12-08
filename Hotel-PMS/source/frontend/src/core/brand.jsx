import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import api, { fileUrl } from './api'
import { setCurrency } from './format'
import { APP } from '../app/meta'

/**
 * White-label branding: business name, logo, brand colour, currency.
 * Loaded from /settings/public, so changes in Settings apply without a rebuild.
 */
const BrandCtx = createContext(null)

function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '')
  if (!m) return null
  const n = parseInt(m[1], 16)
  let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  let h = 0, s = 0
  const l = (max + min) / 2
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    h /= 6
  }
  return [h * 360, s * 100, l * 100]
}

function hslToRgb(h, s, l) {
  s /= 100; l /= 100
  const k = n => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0), f(8), f(4)].map(x => Math.round(x * 255))
}

export function applyBrandColor(hex) {
  const hsl = hexToHsl(hex)
  if (!hsl) return
  const [h, s, l] = hsl
  // lightness ladder anchored so that 600 ≈ the chosen colour
  const L = { 50: 97, 100: 93, 200: 85, 300: 74, 400: 62, 500: Math.min(l + 8, 55), 600: l, 700: Math.max(l - 8, 18), 800: Math.max(l - 15, 14), 900: Math.max(l - 22, 10) }
  const root = document.documentElement
  Object.entries(L).forEach(([k, light]) => {
    const sat = k <= 200 ? Math.min(s, 60) : s
    root.style.setProperty(`--brand-${k}`, hslToRgb(h, sat, light).join(' '))
  })
}

export function BrandProvider({ children }) {
  const [brand, setBrand] = useState({
    business_name: APP.defaultName, brand_color: APP.defaultColor, currency_symbol: '₹', logo: null,
  })

  const load = useCallback(() => {
    return api.get('/settings/public').then(r => {
      const d = r.data.data || {}
      setBrand(b => ({ ...b, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null && v !== '')) }))
    }).catch(() => {})
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    applyBrandColor(brand.brand_color || APP.defaultColor)
    setCurrency(brand.currency_symbol || '₹')
    document.title = `${brand.business_name || APP.defaultName} · ${APP.productName}`
    document.documentElement.style.setProperty('--font-display', APP.displayFont)
  }, [brand])

  return (
    <BrandCtx.Provider value={{ ...brand, logoUrl: brand.logo ? fileUrl(brand.logo) : null, reloadBrand: load }}>
      {children}
    </BrandCtx.Provider>
  )
}

export const useBrand = () => useContext(BrandCtx)
