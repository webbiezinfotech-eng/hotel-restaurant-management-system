import { useState, useMemo } from 'react'
import { moneyShort, money } from '../core/format'

/**
 * Dependency-free SVG charts.
 *   <TrendChart data={[{label, value, value2?}]} type="area|bar" />
 *   <DonutChart data={[{label, value, color?}]} />
 *   <HBarList data={[{label, value, sub?}]} />
 */
const niceMax = v => {
  if (v <= 0) return 10
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
}

export const SERIES_COLORS = ['rgb(var(--brand-600))', '#3f3f46', '#0ea5a4', '#d97706', '#6366f1', '#db2777', '#65a30d', '#0284c7']

export function TrendChart({ data = [], type = 'area', height = 240, format = moneyShort, fullFormat = money, series = ['Value', 'Value 2'] }) {
  const [hover, setHover] = useState(null)
  const W = 720, H = height, pl = 52, pr = 12, pt = 14, pb = 30
  const has2 = data.some(d => d.value2 !== undefined)
  const max = useMemo(() => niceMax(Math.max(0, ...data.map(d => Math.max(+d.value || 0, +d.value2 || 0)))), [data])
  const iw = W - pl - pr, ih = H - pt - pb
  const n = Math.max(1, data.length)
  const step = iw / n
  const x = i => pl + step * i + step / 2
  const y = v => pt + ih - (ih * (+v || 0)) / max
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => max * t)
  const labelEvery = Math.ceil(n / 12)

  const line = key => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join('')
  const area = key => `${line(key)}L${x(n - 1)},${pt + ih}L${x(0)},${pt + ih}Z`

  if (!data.length) return <div className="h-[200px] flex items-center justify-center text-xs text-ink-400">No data for this period</div>

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="tc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--brand-500))" stopOpacity=".22" />
            <stop offset="100%" stopColor="rgb(var(--brand-500))" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="#e7e7e3" strokeDasharray={i ? '3 4' : ''} />
            <text x={pl - 8} y={y(t) + 4} textAnchor="end" fontSize="10.5" fill="#8a8a83">{format(t)}</text>
          </g>
        ))}
        {data.map((d, i) => i % labelEvery === 0 && (
          <text key={i} x={x(i)} y={H - 10} textAnchor="middle" fontSize="10.5" fill="#8a8a83">{d.label}</text>
        ))}
        {type === 'bar' ? data.map((d, i) => {
          const bw = Math.min(28, step * (has2 ? 0.36 : 0.6))
          return (
            <g key={i}>
              <rect x={x(i) - (has2 ? bw : bw / 2)} y={y(d.value)} width={bw} height={Math.max(0, pt + ih - y(d.value))} rx="3" fill={hover === i ? 'rgb(var(--brand-700))' : 'rgb(var(--brand-600))'} />
              {has2 && <rect x={x(i)} y={y(d.value2)} width={bw} height={Math.max(0, pt + ih - y(d.value2))} rx="3" fill={hover === i ? '#27272a' : '#52525b'} />}
            </g>
          )
        }) : (
          <>
            <path d={area('value')} fill="url(#tc-fill)" />
            <path d={line('value')} fill="none" stroke="rgb(var(--brand-600))" strokeWidth="2.2" strokeLinejoin="round" />
            {has2 && <path d={line('value2')} fill="none" stroke="#52525b" strokeWidth="1.8" strokeDasharray="5 4" />}
            {hover !== null && <circle cx={x(hover)} cy={y(data[hover].value)} r="4.5" fill="#fff" stroke="rgb(var(--brand-600))" strokeWidth="2.2" />}
          </>
        )}
        {hover !== null && type !== 'bar' && <line x1={x(hover)} x2={x(hover)} y1={pt} y2={pt + ih} stroke="#a3a39c" strokeDasharray="3 3" />}
        {data.map((d, i) => (
          <rect key={i} x={x(i) - step / 2} y={pt} width={step} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && (
        <div className="absolute pointer-events-none top-1 bg-ink-900 text-white text-xs rounded-lg px-2.5 py-1.5 shadow-pop"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > n / 2 ? '-105%' : '5%'})` }}>
          <div className="font-semibold opacity-70">{data[hover].tip || data[hover].label}</div>
          <div className="font-bold">{series[0]}: {fullFormat(data[hover].value)}</div>
          {has2 && <div className="font-bold opacity-80">{series[1]}: {fullFormat(data[hover].value2)}</div>}
        </div>
      )}
      {has2 && (
        <div className="flex gap-4 justify-end text-[11px] text-ink-500 font-semibold -mt-1">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-brand-600" />{series[0]}</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-ink-600" />{series[1]}</span>
        </div>
      )}
    </div>
  )
}

export function DonutChart({ data = [], size = 168, format = money, centerLabel = 'Total' }) {
  const total = data.reduce((a, d) => a + (+d.value || 0), 0)
  const r = 64, c = 2 * Math.PI * r
  let acc = 0
  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <svg width={size} height={size} viewBox="0 0 168 168" className="shrink-0">
        <circle cx="84" cy="84" r={r} fill="none" stroke="#efefec" strokeWidth="18" />
        {total > 0 && data.map((d, i) => {
          const len = (c * (+d.value || 0)) / total
          const el = <circle key={i} cx="84" cy="84" r={r} fill="none" stroke={d.color || SERIES_COLORS[i % SERIES_COLORS.length]} strokeWidth="18"
            strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`} strokeDashoffset={-acc} transform="rotate(-90 84 84)" />
          acc += len
          return el
        })}
        <text x="84" y="80" textAnchor="middle" fontSize="11" fill="#8a8a83" fontWeight="600">{centerLabel}</text>
        <text x="84" y="98" textAnchor="middle" fontSize="15" fill="#18181b" fontWeight="800">{moneyShort(total).replace(/^[^\d-]+/, m => m)}</text>
      </svg>
      <div className="flex-1 min-w-[210px] space-y-2">
        {data.map((d, i) => (
          <div key={i} className="flex items-center gap-2.5 text-sm">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: d.color || SERIES_COLORS[i % SERIES_COLORS.length] }} />
            <span className="flex-1 text-ink-600 truncate">{d.label}</span>
            <span className="font-bold text-ink-900 tabular-nums">{format(d.value)}</span>
            <span className="w-10 text-right text-xs text-ink-400 tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </div>
        ))}
        {!data.length && <p className="text-xs text-ink-400">No data</p>}
      </div>
    </div>
  )
}

export function HBarList({ data = [], format = v => v, empty = 'No data' }) {
  const max = Math.max(1, ...data.map(d => +d.value || 0))
  if (!data.length) return <p className="text-xs text-ink-400 py-6 text-center">{empty}</p>
  return (
    <div className="space-y-3">
      {data.map((d, i) => (
        <div key={i}>
          <div className="flex items-baseline justify-between gap-2 text-sm mb-1">
            <span className="font-semibold text-ink-800 truncate">{d.label}</span>
            <span className="text-xs text-ink-500 tabular-nums shrink-0">{d.sub && <span className="mr-2">{d.sub}</span>}<b className="text-ink-900">{format(d.value)}</b></span>
          </div>
          <div className="h-1.5 rounded-full bg-ink-100 overflow-hidden">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${(100 * (+d.value || 0)) / max}%`, opacity: 1 - i * 0.07 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Radial gauge for a percentage (e.g. occupancy). */
export function Gauge({ value = 0, label, size = 140 }) {
  const v = Math.max(0, Math.min(100, +value || 0))
  const r = 52, c = Math.PI * r
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 140 86">
      <path d="M18 76 A52 52 0 0 1 122 76" fill="none" stroke="#efefec" strokeWidth="12" strokeLinecap="round" />
      <path d="M18 76 A52 52 0 0 1 122 76" fill="none" stroke="rgb(var(--brand-600))" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} />
      <text x="70" y="66" textAnchor="middle" fontSize="22" fontWeight="800" fill="#18181b">{Math.round(v)}%</text>
      {label && <text x="70" y="82" textAnchor="middle" fontSize="10" fill="#8a8a83" fontWeight="600">{label}</text>}
    </svg>
  )
}
