import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'
import { ymd, addDays, initials } from '../core/format'

export { Icon }

export const Spinner = ({ size = 18, className = '' }) => (
  <svg className={`animate-spin text-ink-400 ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
)

export const Loading = ({ label = 'Loading…', className = '' }) => (
  <div className={`flex items-center justify-center gap-2 py-16 text-sm text-ink-500 ${className}`}><Spinner /> {label}</div>
)

export function PageHeader({ title, subtitle, actions, children }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-5">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="text-sm text-ink-500 mt-1">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Modal({ open, onClose, title, subtitle, size = 'md', children, footer, side = false }) {
  useEffect(() => {
    if (!open) return
    const h = e => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl', full: 'max-w-7xl' }[size]
  return createPortal(
    <div className={`fixed inset-0 z-50 flex ${side ? 'justify-end' : 'items-end sm:items-center justify-center p-0 sm:p-4'}`}>
      <div className="absolute inset-0 bg-ink-950/40 backdrop-blur-[1px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" className={`relative bg-white w-full ${w} ${side ? 'h-full' : 'max-h-[92vh] rounded-t-2xl sm:rounded-2xl'} shadow-pop flex flex-col animate-in`}>
        {title && (
          <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-ink-100">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-ink-900 truncate">{title}</h3>
              {subtitle && <p className="text-xs text-ink-500 mt-0.5">{subtitle}</p>}
            </div>
            <button className="btn-ghost btn-icon -mr-2 -mt-1" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="px-5 py-3.5 border-t border-ink-100 flex flex-wrap justify-end gap-2 bg-ink-50/50 rounded-b-2xl">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

/* ---------- Promise-based confirm / prompt ---------- */
let confirmSetter = null
export function confirm(opts) {
  return new Promise(resolve => {
    if (!confirmSetter) { resolve(window.confirm(opts.message || opts.title)); return }
    confirmSetter({ ...opts, resolve })
  })
}
export function ConfirmHost() {
  const [s, setS] = useState(null)
  const [val, setVal] = useState('')
  useEffect(() => { confirmSetter = o => { setVal(o.defaultValue || ''); setS(o) }; return () => { confirmSetter = null } }, [])
  if (!s) return null
  const close = r => { s.resolve(r); setS(null) }
  const ok = () => {
    if (s.input && s.required && !String(val).trim()) return
    close(s.input ? val : true)
  }
  return (
    <Modal open onClose={() => close(s.input ? null : false)} title={s.title || 'Are you sure?'} size="sm"
      footer={<>
        <button className="btn-secondary" onClick={() => close(s.input ? null : false)}>{s.cancelText || 'Cancel'}</button>
        <button className={s.danger ? 'btn-danger' : 'btn-primary'} onClick={ok} autoFocus={!s.input}>{s.confirmText || 'Confirm'}</button>
      </>}>
      {s.message && <p className="text-sm text-ink-600 leading-relaxed">{s.message}</p>}
      {s.input && (
        <div className="mt-3">
          {s.label && <label className="label">{s.label}</label>}
          {s.multiline
            ? <textarea className="input" autoFocus value={val} onChange={e => setVal(e.target.value)} placeholder={s.placeholder} />
            : <input className="input" autoFocus type={s.type || 'text'} value={val} onChange={e => setVal(e.target.value)} placeholder={s.placeholder} onKeyDown={e => e.key === 'Enter' && ok()} />}
        </div>
      )}
    </Modal>
  )
}

/* ---------- Badges ---------- */
const TONES = {
  gray: 'bg-ink-100 text-ink-600', green: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15',
  red: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/15', amber: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  blue: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/15', violet: 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/15',
  brand: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/15', dark: 'bg-ink-900 text-white',
}
export const Badge = ({ tone = 'gray', children, dot, className = '' }) => (
  <span className={`badge ${TONES[tone] || TONES.gray} ${className}`}>
    {dot && <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />}{children}
  </span>
)

/** <StatusBadge status="paid" map={{ paid: ['green','Paid'] }} /> */
export const StatusBadge = ({ status, map = {} }) => {
  const [tone, label] = map[status] || ['gray', String(status || '—').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())]
  return <Badge tone={tone} dot>{label}</Badge>
}

export function StatCard({ label, value, icon, hint, tone = 'ink', onClick, trend }) {
  const toneCls = { ink: 'bg-ink-100 text-ink-700', brand: 'bg-brand-50 text-brand-700', green: 'bg-emerald-50 text-emerald-700', red: 'bg-red-50 text-red-600', amber: 'bg-amber-50 text-amber-700', blue: 'bg-sky-50 text-sky-700', violet: 'bg-violet-50 text-violet-700' }[tone]
  return (
    <div onClick={onClick} className={`card p-4 flex flex-col gap-3 ${onClick ? 'cursor-pointer hover:shadow-pop transition-shadow' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-500">{label}</span>
        {icon && <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${toneCls}`}><Icon name={icon} size={16} /></span>}
      </div>
      <div className="text-[22px] leading-none font-extrabold text-ink-900 tracking-tight tabular-nums">{value}</div>
      {(hint || trend !== undefined) && (
        <div className="flex items-center gap-1.5 text-xs text-ink-500">
          {trend !== undefined && trend !== null && (
            <span className={`inline-flex items-center gap-0.5 font-bold ${trend >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              <Icon name={trend >= 0 ? 'trendUp' : 'trendDown'} size={13} />{Math.abs(trend).toFixed(0)}%
            </span>
          )}
          {hint}
        </div>
      )}
    </div>
  )
}

export const EmptyState = ({ icon = 'layers', title = 'Nothing here yet', message, action, compact }) => (
  <div className={`flex flex-col items-center justify-center text-center ${compact ? 'py-8' : 'py-14'} px-4`}>
    <div className="w-11 h-11 rounded-xl bg-ink-100 text-ink-500 flex items-center justify-center mb-3"><Icon name={icon} size={20} /></div>
    <p className="text-sm font-bold text-ink-800">{title}</p>
    {message && <p className="text-xs text-ink-500 mt-1 max-w-sm">{message}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
)

export function Tabs({ tabs, value, onChange, className = '' }) {
  return (
    <div className={`flex gap-1 overflow-x-auto scrollbar-none border-b border-ink-200 ${className}`}>
      {tabs.map(t => (
        <button key={t.key} onClick={() => onChange(t.key)}
          className={`relative h-10 px-3 text-[13px] font-semibold whitespace-nowrap transition-colors ${value === t.key ? 'text-ink-900' : 'text-ink-500 hover:text-ink-800'}`}>
          <span className="inline-flex items-center gap-1.5">{t.icon && <Icon name={t.icon} size={15} />}{t.label}
            {t.count !== undefined && t.count !== null && <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${value === t.key ? 'bg-ink-900 text-white' : 'bg-ink-100 text-ink-600'}`}>{t.count}</span>}
          </span>
          {value === t.key && <span className="absolute left-2 right-2 -bottom-px h-0.5 rounded-full bg-brand-600" />}
        </button>
      ))}
    </div>
  )
}

export function Segmented({ options, value, onChange, size = 'md' }) {
  return (
    <div className="inline-flex p-0.5 rounded-lg bg-ink-100 gap-0.5">
      {options.map(o => {
        const k = typeof o === 'string' ? o : o.value
        const l = typeof o === 'string' ? o : o.label
        return (
          <button key={k} type="button" onClick={() => onChange(k)}
            className={`${size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]'} rounded-md font-semibold transition ${value === k ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'}`}>
            {l}
          </button>
        )
      })}
    </div>
  )
}

export const Field = ({ label, hint, children, className = '', required }) => (
  <div className={className}>
    {label && <label className="label">{label}{required && <span className="text-red-500"> *</span>}</label>}
    {children}
    {hint && <p className="hint">{hint}</p>}
  </div>
)

export const Toggle = ({ checked, onChange, label, hint, disabled }) => (
  <label className={`flex items-start gap-3 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
    <button type="button" disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative mt-0.5 w-9 h-5 rounded-full transition-colors shrink-0 ${checked ? 'bg-brand-600' : 'bg-ink-300'}`}>
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`} />
    </button>
    {(label || hint) && <span><span className="block text-sm font-semibold text-ink-800">{label}</span>{hint && <span className="block text-xs text-ink-500 mt-0.5">{hint}</span>}</span>}
  </label>
)

export function SearchBox({ value, onChange, placeholder = 'Search…', className = '', autoFocus }) {
  return (
    <div className={`relative ${className}`}>
      <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
      <input className="input pl-9" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} />
      {value && <button className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-700" onClick={() => onChange('')}><Icon name="x" size={14} /></button>}
    </div>
  )
}

const presets = () => {
  const t = new Date()
  const first = new Date(t.getFullYear(), t.getMonth(), 1)
  const lastMonthEnd = new Date(t.getFullYear(), t.getMonth(), 0)
  const lastMonthStart = new Date(t.getFullYear(), t.getMonth() - 1, 1)
  return [
    ['Today', ymd(t), ymd(t)],
    ['Yesterday', addDays(ymd(t), -1), addDays(ymd(t), -1)],
    ['7 days', addDays(ymd(t), -6), ymd(t)],
    ['30 days', addDays(ymd(t), -29), ymd(t)],
    ['This month', ymd(first), ymd(t)],
    ['Last month', ymd(lastMonthStart), ymd(lastMonthEnd)],
  ]
}
export function DateRange({ from, to, onChange, compact }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!compact && <div className="flex flex-wrap gap-1">
        {(() => { const ps = presets(); const hit = ps.findIndex(([, f, t]) => from === f && to === t); return ps.map(([l, f, t], i) => (
          <button key={l} onClick={() => onChange({ from: f, to: t })} className={`chip h-7 text-[11px] ${i === hit ? 'chip-active' : ''}`}>{l}</button>
        )) })()}
      </div>}
      <div className="flex items-center gap-1.5">
        <input type="date" className="input input-sm w-[140px]" value={from} max={to} onChange={e => onChange({ from: e.target.value, to })} />
        <span className="text-ink-400 text-xs">to</span>
        <input type="date" className="input input-sm w-[140px]" value={to} min={from} onChange={e => onChange({ from, to: e.target.value })} />
      </div>
    </div>
  )
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.total <= meta.per_page) return meta ? <div className="px-4 py-3 text-xs text-ink-500 border-t border-ink-100">{meta.total} record{meta.total === 1 ? '' : 's'}</div> : null
  const pages = Math.ceil(meta.total / meta.per_page)
  const start = (meta.page - 1) * meta.per_page + 1
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-ink-100 text-xs text-ink-500">
      <span>{start}–{Math.min(meta.total, start + meta.per_page - 1)} of {meta.total}</span>
      <div className="flex items-center gap-1">
        <button className="btn-secondary btn-xs" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}><Icon name="chevronLeft" size={14} /></button>
        <span className="px-2 font-semibold text-ink-700">{meta.page} / {pages}</span>
        <button className="btn-secondary btn-xs" disabled={meta.page >= pages} onClick={() => onPage(meta.page + 1)}><Icon name="chevronRight" size={14} /></button>
      </div>
    </div>
  )
}

/**
 * columns: [{ key, label, render?(row), align?: 'right'|'center', className?, headClass? }]
 */
export function DataTable({ columns, rows, loading, empty, onRowClick, rowKey = 'id', footer, rowClass, dense }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>{columns.map(c => <th key={c.key || c.label} className={`${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : ''} ${c.headClass || ''}`}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {loading && !rows?.length && <tr><td colSpan={columns.length}><Loading /></td></tr>}
          {!loading && !rows?.length && <tr><td colSpan={columns.length}>{empty || <EmptyState compact title="No records found" />}</td></tr>}
          {rows?.map((r, i) => (
            <tr key={r[rowKey] ?? i} onClick={onRowClick ? () => onRowClick(r) : undefined} className={`${onRowClick ? 'cursor-pointer' : ''} ${rowClass ? rowClass(r) : ''}`}>
              {columns.map(c => (
                <td key={c.key || c.label} className={`${dense ? '!py-2' : ''} ${c.align === 'right' ? 'text-right tabular-nums' : c.align === 'center' ? 'text-center' : ''} ${c.className || ''}`}>
                  {c.render ? c.render(r) : (r[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer}
      </table>
    </div>
  )
}

export function Avatar({ name, size = 32, className = '' }) {
  const palette = ['bg-brand-100 text-brand-800', 'bg-sky-100 text-sky-800', 'bg-emerald-100 text-emerald-800', 'bg-amber-100 text-amber-800', 'bg-violet-100 text-violet-800', 'bg-rose-100 text-rose-800']
  const idx = String(name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length
  return (
    <span className={`inline-flex items-center justify-center rounded-full font-bold shrink-0 ${palette[idx]} ${className}`} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials(name)}
    </span>
  )
}

/** Dropdown menu: <Dropdown trigger={<button/>} items={[{label, icon, onClick, danger, hidden}]} /> */
export function Dropdown({ trigger, items, align = 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  const visible = items.filter(i => i && !i.hidden)
  return (
    <div className="relative inline-block" ref={ref} onClick={e => e.stopPropagation()}>
      <span onClick={() => setOpen(o => !o)}>{trigger}</span>
      {open && (
        <div className={`absolute z-40 mt-1 ${align === 'right' ? 'right-0' : 'left-0'} min-w-[180px] bg-white rounded-xl shadow-pop py-1 animate-in`}>
          {visible.map((it, i) => it.divider ? <div key={i} className="my-1 divider" /> : (
            <button key={i} disabled={it.disabled} onClick={() => { setOpen(false); it.onClick?.() }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-left hover:bg-ink-50 disabled:opacity-40 ${it.danger ? 'text-red-600' : 'text-ink-700'}`}>
              {it.icon && <Icon name={it.icon} size={15} />}{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export const RowActions = ({ items }) => (
  <Dropdown trigger={<button className="btn-ghost btn-icon h-8 w-8"><Icon name="more" /></button>} items={items} />
)

export const VegMark = ({ type }) => {
  const c = type === 'nonveg' ? 'border-red-700 text-red-700' : type === 'egg' ? 'border-amber-600 text-amber-600' : 'border-emerald-700 text-emerald-700'
  return <span className={`veg-dot ${c}`} title={type}><span className={`w-1.5 h-1.5 rounded-full bg-current`} /></span>
}

export const KeyVal = ({ k, v, strong }) => (
  <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
    <span className="text-ink-500">{k}</span><span className={`tabular-nums text-right ${strong ? 'font-extrabold text-ink-900' : 'font-semibold text-ink-800'}`}>{v}</span>
  </div>
)

export function Section({ title, subtitle, children, actions, className = '' }) {
  return (
    <div className={`card ${className}`}>
      {(title || actions) && (
        <div className="card-header">
          <div><h3 className="card-title">{title}</h3>{subtitle && <p className="text-xs text-ink-500 mt-0.5">{subtitle}</p>}</div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  )
}

export function InfoBanner({ tone = 'amber', icon = 'info', children, action }) {
  const c = { amber: 'bg-amber-50 text-amber-900 border-amber-200', blue: 'bg-sky-50 text-sky-900 border-sky-200', red: 'bg-red-50 text-red-900 border-red-200', green: 'bg-emerald-50 text-emerald-900 border-emerald-200' }[tone]
  return (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm ${c}`}>
      <Icon name={icon} size={17} className="shrink-0" /><div className="flex-1">{children}</div>{action}
    </div>
  )
}
