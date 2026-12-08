let currencySymbol = '₹'
export const setCurrency = s => { currencySymbol = s || '₹' }

const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

/** ₹1,23,456.00 */
export const money = v => `${currencySymbol}${inr.format(Number(v) || 0)}`
/** ₹1,23,456 (no decimals) */
export const money0 = v => `${currencySymbol}${inr0.format(Math.round(Number(v) || 0))}`
/** Compact: ₹1.2L, ₹45.3K */
export const moneyShort = v => {
  const n = Number(v) || 0
  const a = Math.abs(n)
  if (a >= 1e7) return `${currencySymbol}${(n / 1e7).toFixed(1)}Cr`
  if (a >= 1e5) return `${currencySymbol}${(n / 1e5).toFixed(1)}L`
  if (a >= 1e3) return `${currencySymbol}${(n / 1e3).toFixed(1)}K`
  return `${currencySymbol}${Math.round(n)}`
}
export const num = v => inr0.format(Number(v) || 0)
export const qty = v => { const n = Number(v) || 0; return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '') }
export const pct = v => `${(Number(v) || 0).toFixed(1).replace(/\.0$/, '')}%`

const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const parse = v => {
  if (!v) return null
  if (v instanceof Date) return v
  const s = String(v)
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00') : new Date(s.replace(' ', 'T'))
  return isNaN(d) ? null : d
}
/** 07 Dec 2026 */
export const date = v => { const d = parse(v); return d ? `${String(d.getDate()).padStart(2, '0')} ${M[d.getMonth()]} ${d.getFullYear()}` : '—' }
/** 07 Dec */
export const dateShort = v => { const d = parse(v); return d ? `${String(d.getDate()).padStart(2, '0')} ${M[d.getMonth()]}` : '—' }
/** 3:45 PM */
export const time = v => {
  if (!v) return '—'
  const s = String(v)
  const d = /^\d{2}:\d{2}/.test(s) ? new Date(`2000-01-01T${s.slice(0, 5)}:00`) : parse(s)
  if (!d) return '—'
  let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0'); const ap = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${h}:${m} ${ap}`
}
export const dateTime = v => (v ? `${date(v)}, ${time(v)}` : '—')
export const monthLabel = ym => { if (!ym) return ''; const [y, m] = ym.split('-'); return `${M[+m - 1]} ${y}` }

/** "5 min ago" */
export const ago = v => {
  const d = parse(v); if (!d) return '—'
  const s = Math.floor((Date.now() - d.getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`
  return `${Math.floor(s / 86400)} d ago`
}
export const minutesSince = v => { const d = parse(v); return d ? Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000)) : 0 }

/** Local YYYY-MM-DD */
export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDays = (v, n) => { const d = parse(v) || new Date(); const x = new Date(d); x.setDate(x.getDate() + n); return ymd(x) }
export const today = () => ymd()
export const thisMonth = () => ymd().slice(0, 7)
export const nightsBetween = (a, b) => { const x = parse(a), y = parse(b); if (!x || !y) return 0; return Math.max(0, Math.round((y - x) / 86400000)) }

const ACRO = { Upi: 'UPI', Ota: 'OTA', Gst: 'GST', Kot: 'KOT', Qr: 'QR', Id: 'ID', Ac: 'AC', Neft: 'NEFT', Pos: 'POS' }
export const titleCase = s => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).replace(/\b[A-Z][a-z]+\b/g, w => ACRO[w] || w)
export const initials = name => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
