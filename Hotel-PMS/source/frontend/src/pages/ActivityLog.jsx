import { useState } from 'react'
import { useFetch, useDebounce } from '../core/hooks'
import { dateTime, titleCase } from '../core/format'
import { APP } from '../app/product'
import { PageHeader, DataTable, Pagination, SearchBox, DateRange, Avatar, Badge } from '../ui'

const tone = a => (/delete|cancel|refund|void/.test(a) ? 'red' : /create|login|paid|opened/.test(a) ? 'green' : /update|change/.test(a) ? 'blue' : 'gray')

export default function ActivityLog() {
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [user, setUser] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const [page, setPage] = useState(1)
  const { data: staff } = useFetch('/staff/lookup')
  const { data, meta, loading } = useFetch('/activity-logs', { q: dq, user_id: user, page, per_page: 30, ...(range.from ? range : {}) })
  return (
    <div>
      <PageHeader title="Activity log" subtitle="Who did what and when — every sign-in, change, payment and cancellation" />
      <div className="card">
        <div className="flex flex-wrap gap-2 p-3 border-b border-ink-100">
          <SearchBox value={q} onChange={v => { setQ(v); setPage(1) }} className="w-full sm:w-64" />
          <select className="input w-auto" value={user} onChange={e => { setUser(e.target.value); setPage(1) }}>
            <option value="">All staff</option>{staff?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <DateRange from={range.from} to={range.to} onChange={r => { setRange(r); setPage(1) }} compact />
        </div>
        <DataTable loading={loading} rows={data || []} dense columns={[
          { key: 'created_at', label: 'When', render: r => <span className="text-xs text-ink-500 whitespace-nowrap">{dateTime(r.created_at)}</span> },
          { key: 'user_name', label: 'Staff', render: r => r.user_name ? <div className="flex items-center gap-2"><Avatar name={r.user_name} size={24} /><span className="font-medium">{r.user_name}</span><span className="text-xs text-ink-400">{APP.roleLabel(r.user_role)}</span></div> : <span className="text-ink-400">System / Guest</span> },
          { key: 'action', label: 'Action', render: r => <Badge tone={tone(r.action)}>{titleCase(r.action)}</Badge> },
          { key: 'entity', label: 'Section', render: r => <span className="text-ink-600">{r.entity}{r.entity_id ? <span className="text-ink-400"> #{r.entity_id}</span> : ''}</span> },
          { key: 'details', label: 'Details', render: r => <span className="text-xs text-ink-600">{r.details || '—'}</span> },
          { key: 'ip', label: 'IP', render: r => <span className="text-[11px] font-mono text-ink-400">{r.ip}</span> },
        ]} />
        <Pagination meta={meta} onPage={setPage} />
      </div>
    </div>
  )
}
