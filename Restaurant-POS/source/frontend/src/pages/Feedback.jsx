import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch } from '../core/hooks'
import { dateTime } from '../core/format'
import { PageHeader, StatCard, Pagination, DateRange, Badge, Modal, Field, Icon, EmptyState, Loading } from '../ui'

const Stars = ({ n, size = 14 }) => <span className="inline-flex">{[1, 2, 3, 4, 5].map(i => <Icon key={i} name="star" size={size} className={i <= n ? 'text-amber-500' : 'text-ink-200'} fill="currentColor" />)}</span>

export default function Feedback() {
  const [range, setRange] = useState({ from: '', to: '' })
  const [rating, setRating] = useState('')
  const [page, setPage] = useState(1)
  const { data, meta, loading, reload } = useFetch('/feedback', { rating, page, ...(range.from ? range : {}) })
  const [f, setF] = useState(null)
  const s = meta?.stats || {}
  const total = (meta?.distribution || []).reduce((a, d) => a + +d.c, 0)
  const save = async () => { try { await api.post('/feedback', f); toast.success('Feedback saved'); setF(null); reload() } catch (e) { toast.error(errMsg(e)) } }
  const avg = v => (v ? (+v).toFixed(1) : '—')
  return (
    <div>
      <PageHeader title="Guest feedback" subtitle="Ratings from the QR menu and those entered by staff" actions={<button className="btn-primary" onClick={() => setF({ rating: 5, food_rating: 5, service_rating: 5, ambience_rating: 5, name: '', phone: '', comment: '' })}><Icon name="plus" size={16} />Add feedback</button>} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <StatCard label="Overall rating" value={<span className="flex items-center gap-2">{avg(s.avg_rating)} <Stars n={Math.round(s.avg_rating || 0)} size={16} /></span>} icon="star" tone="amber" hint={`${s.count || 0} reviews`} />
        <StatCard label="Food" value={avg(s.avg_food)} icon="chef" />
        <StatCard label="Service" value={avg(s.avg_service)} icon="concierge" />
        <StatCard label="Ambience" value={avg(s.avg_ambience)} icon="sparkles" />
      </div>
      <div className="grid lg:grid-cols-[280px_1fr] gap-5">
        <div className="card-pad h-fit">
          <p className="card-title mb-3">Rating breakdown</p>
          {[5, 4, 3, 2, 1].map(r => {
            const c = +((meta?.distribution || []).find(d => +d.rating === r)?.c || 0)
            return (
              <button key={r} onClick={() => { setRating(rating === String(r) ? '' : String(r)); setPage(1) }} className={`w-full flex items-center gap-2 py-1.5 text-sm rounded ${rating === String(r) ? 'font-bold' : ''}`}>
                <span className="w-3">{r}</span><Icon name="star" size={13} className="text-amber-500" fill="currentColor" />
                <span className="flex-1 h-2 rounded-full bg-ink-100 overflow-hidden"><span className="block h-full bg-amber-400" style={{ width: `${total ? (c / total) * 100 : 0}%` }} /></span>
                <span className="w-8 text-right text-xs text-ink-500">{c}</span>
              </button>
            )
          })}
          <div className="mt-4"><DateRange from={range.from} to={range.to} onChange={r => { setRange(r); setPage(1) }} compact /></div>
        </div>
        <div className="card">
          {loading && !data ? <Loading /> : !data?.length ? <EmptyState icon="star" title="No feedback yet" /> : (
            <div className="divide-y divide-ink-100">
              {data.map(fb => (
                <div key={fb.id} className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <Stars n={fb.rating} />
                    <span className="text-sm font-semibold">{fb.customer_name || fb.name || 'Anonymous'}</span>
                    <Badge tone={fb.source === 'qr' ? 'amber' : 'gray'}>{fb.source === 'qr' ? 'QR menu' : 'Staff'}</Badge>
                    <span className="ml-auto text-xs text-ink-400">{dateTime(fb.created_at)}</span>
                  </div>
                  {fb.comment && <p className="text-sm text-ink-700 mt-2">“{fb.comment}”</p>}
                  <p className="text-xs text-ink-500 mt-1.5">Food {fb.food_rating || '—'} · Service {fb.service_rating || '—'} · Ambience {fb.ambience_rating || '—'}{fb.order_no && ` · ${fb.order_no}`}</p>
                </div>
              ))}
            </div>
          )}
          <Pagination meta={meta} onPage={setPage} />
        </div>
      </div>
      <Modal open={!!f} onClose={() => setF(null)} title="Add feedback" footer={<><button className="btn-secondary" onClick={() => setF(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
        {f && <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3"><Field label="Guest name"><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field><Field label="Phone"><input className="input" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field></div>
          {[['rating', 'Overall'], ['food_rating', 'Food'], ['service_rating', 'Service'], ['ambience_rating', 'Ambience']].map(([k, l]) => (
            <div key={k} className="flex items-center justify-between"><span className="text-sm font-semibold">{l}</span><div className="flex gap-1">{[1, 2, 3, 4, 5].map(n => <button key={n} onClick={() => setF({ ...f, [k]: n })}><Icon name="star" size={22} className={n <= f[k] ? 'text-amber-500' : 'text-ink-200'} fill="currentColor" /></button>)}</div></div>
          ))}
          <Field label="Comment"><textarea className="input" value={f.comment} onChange={e => setF({ ...f, comment: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  )
}
