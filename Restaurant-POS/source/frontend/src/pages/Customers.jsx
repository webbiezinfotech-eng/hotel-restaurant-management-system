import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { useBrand } from '../core/brand'
import { money, money0, date, dateShort, dateTime, ago, titleCase } from '../core/format'
import { exportExcel } from '../core/exporter'
import { PageHeader, Tabs, DataTable, Pagination, SearchBox, Avatar, Badge, Modal, Loading, StatCard, Icon, Field, KeyVal, EmptyState, StatusBadge } from '../ui'
import { FormFields } from '../ui/CrudPage'
import { PAY_ST } from './Bills'

const FIELDS = [
  { name: 'name', label: 'Name', required: true }, { name: 'phone', label: 'Mobile' },
  { name: 'email', label: 'Email' }, { name: 'tags', label: 'Tags', placeholder: 'VIP, Corporate…' },
  { name: 'birthday', label: 'Birthday', type: 'date' }, { name: 'anniversary', label: 'Anniversary', type: 'date' },
  { name: 'address', label: 'Address', type: 'textarea', rows: 2 },
  { name: 'preferences', label: 'Preferences / notes', type: 'textarea', rows: 2, placeholder: 'Less spicy, Jain, window seat…' },
]

function CustomerDrawer({ id, onClose, onEdit, onChanged }) {
  const { data: c, loading, reload } = useFetch(id ? `/customers/${id}` : null)
  const [pts, setPts] = useState(null)
  const savePts = async () => { try { await api.post(`/customers/${id}/points`, pts); toast.success('Points updated'); setPts(null); reload(); onChanged() } catch (e) { toast.error(errMsg(e)) } }
  return (
    <Modal open={!!id} onClose={onClose} side size="md" title="Customer profile">
      {loading || !c ? <Loading /> : (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar name={c.name} size={52} />
            <div className="flex-1"><p className="text-lg font-bold">{c.name} {c.tags && <Badge tone="brand">{c.tags}</Badge>}</p><p className="text-sm text-ink-500">{c.phone || 'No phone'}{c.email && ` · ${c.email}`}</p></div>
            <button className="btn-secondary btn-sm" onClick={() => onEdit(c)}><Icon name="edit" size={14} />Edit</button>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="card p-3 text-center"><p className="text-xs text-ink-500">Visits</p><p className="text-xl font-extrabold">{c.visits}</p></div>
            <div className="card p-3 text-center"><p className="text-xs text-ink-500">Spent</p><p className="text-xl font-extrabold">{money0(c.total_spent)}</p></div>
            <div className="card p-3 text-center bg-violet-50"><p className="text-xs text-violet-700">Points</p><p className="text-xl font-extrabold text-violet-800">{c.loyalty_points}</p></div>
          </div>
          {+c.due > 0 && <p className="text-sm font-semibold text-red-600">Outstanding: {money(c.due)}</p>}
          <div className="card p-4 text-sm space-y-1">
            <KeyVal k="Birthday" v={c.birthday ? dateShort(c.birthday) : '—'} />
            <KeyVal k="Anniversary" v={c.anniversary ? dateShort(c.anniversary) : '—'} />
            <KeyVal k="Last visit" v={c.last_visit_at ? ago(c.last_visit_at) : '—'} />
            <KeyVal k="Customer since" v={date(c.created_at)} />
            {c.preferences && <p className="pt-2 text-ink-600"><Icon name="info" size={13} className="inline -mt-0.5" /> {c.preferences}</p>}
          </div>
          {c.favourites?.length > 0 && <div><p className="label">Favourite dishes</p><div className="flex flex-wrap gap-1.5">{c.favourites.map(f => <Badge key={f.name}>{f.name} × {+f.qty}</Badge>)}</div></div>}
          <div>
            <div className="flex justify-between items-center mb-2"><p className="label !mb-0">Loyalty history</p><button className="btn-ghost btn-xs" onClick={() => setPts({ points: '', note: '' })}>Adjust points</button></div>
            {c.loyalty.slice(0, 8).map(l => <div key={l.id} className="flex justify-between text-xs py-1.5 border-b border-ink-100"><span>{titleCase(l.kind)} · {l.note} <span className="text-ink-400">{dateTime(l.created_at)}</span></span><b className={l.points < 0 ? 'text-red-600' : 'text-emerald-700'}>{l.points > 0 ? '+' : ''}{l.points}</b></div>)}
            {!c.loyalty.length && <p className="text-xs text-ink-400">No points activity yet</p>}
          </div>
          <div>
            <p className="label">Order history</p>
            {c.bills.slice(0, 12).map(b => <div key={b.id} className="flex justify-between items-center text-sm py-1.5 border-b border-ink-100"><span>{b.bill_no} <span className="text-xs text-ink-400">· {dateTime(b.created_at)}</span></span><span className="flex items-center gap-2"><StatusBadge status={b.status === 'cancelled' ? 'cancelled' : b.payment_status} map={PAY_ST} /><b>{money(b.grand_total)}</b></span></div>)}
            {!c.bills.length && <p className="text-xs text-ink-400">No bills yet</p>}
          </div>
          {c.feedback?.length > 0 && <div><p className="label">Feedback</p>{c.feedback.map(f => <p key={f.id} className="text-sm py-1"><span className="text-amber-500">{'★'.repeat(f.rating)}</span> {f.comment}</p>)}</div>}
        </div>
      )}
      <Modal open={!!pts} onClose={() => setPts(null)} size="sm" title="Adjust loyalty points" footer={<><button className="btn-secondary" onClick={() => setPts(null)}>Cancel</button><button className="btn-primary" onClick={savePts}>Save</button></>}>
        {pts && <div className="space-y-4"><Field label="Points" hint="Use a negative number to deduct"><input type="number" className="input" value={pts.points} onChange={e => setPts({ ...pts, points: e.target.value })} /></Field><Field label="Reason"><input className="input" value={pts.note} onChange={e => setPts({ ...pts, note: e.target.value })} /></Field></div>}
      </Modal>
    </Modal>
  )
}

function Events() {
  const { data, loading } = useFetch('/customers/events', { days: 30 })
  const brand = useBrand()
  const wa = e => {
    const text = e.type === 'birthday' ? `Happy Birthday, ${e.name.split(' ')[0]}! 🎂 Celebrate with us at ${brand.business_name} — enjoy 20% off with code BDAY20.` : `Happy Anniversary, ${e.name.split(' ')[0]}! 💐 Make it special at ${brand.business_name} — a complimentary dessert is on us.`
    window.open(`https://wa.me/91${String(e.phone).slice(-10)}?text=${encodeURIComponent(text)}`, '_blank')
  }
  if (loading) return <Loading />
  return (
    <div className="card">
      {!data?.length ? <EmptyState icon="gift" title="No birthdays or anniversaries in the next 30 days" /> : (
        <div className="divide-y divide-ink-100">
          {data.map((e, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${e.type === 'birthday' ? 'bg-brand-50 text-brand-700' : 'bg-violet-50 text-violet-700'}`}><Icon name={e.type === 'birthday' ? 'gift' : 'heart'} size={18} /></div>
              <div className="flex-1"><p className="font-semibold text-sm">{e.name}</p><p className="text-xs text-ink-500">{titleCase(e.type)} · {dateShort(e.date)} · {e.visits} visits · {money0(e.total_spent)} spent</p></div>
              <Badge tone={e.in_days === 0 ? 'green' : e.in_days <= 3 ? 'amber' : 'gray'}>{e.in_days === 0 ? 'Today' : `in ${e.in_days} days`}</Badge>
              {e.phone && <button className="btn-secondary btn-sm" onClick={() => wa(e)}><Icon name="message" size={14} />Send offer</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Customers() {
  const brand = useBrand()
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [seg, setSeg] = useState('')
  const [sort, setSort] = useState('recent')
  const [page, setPage] = useState(1)
  const { data, meta, loading, reload } = useFetch(tab === 'all' ? '/customers' : null, { q: dq, segment: seg, sort, page })
  const [form, setForm] = useState(null)
  const [view, setView] = useState(null)
  const save = async () => {
    try { const r = form.id ? await api.put(`/customers/${form.id}`, form) : await api.post('/customers', form); toast.success(r.data.message); setForm(null); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  return (
    <div>
      <PageHeader title="Customers & loyalty" subtitle="Guest profiles, visit history, preferences and loyalty points"
        actions={<>
          <button className="btn-secondary" onClick={async () => { const r = await api.get('/customers', { params: { per_page: 500 } }); exportExcel({ title: 'Customers', business: brand.business_name, rows: r.data.data, columns: [{ key: 'name', label: 'Name' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'visits', label: 'Visits', number: true }, { key: 'total_spent', label: 'Spent', money: true }, { key: 'loyalty_points', label: 'Points', number: true }, { key: 'birthday', label: 'Birthday' }, { key: 'last_visit_at', label: 'Last visit' }] }) }}><Icon name="download" size={16} />Excel</button>
          <button className="btn-primary" onClick={() => setForm({})}><Icon name="plus" size={16} />Add customer</button>
        </>} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        <StatCard label="Total customers" value={meta?.stats?.total ?? '—'} icon="users" tone="brand" />
        <StatCard label="Regulars (5+ visits)" value={meta?.stats?.loyal ?? '—'} icon="heart" tone="green" onClick={() => { setTab('all'); setSeg('loyal') }} />
        <StatCard label="Points outstanding" value={meta?.stats?.points ?? '—'} icon="gift" tone="violet" />
      </div>
      <Tabs value={tab} onChange={setTab} className="mb-4" tabs={[{ key: 'all', label: 'All customers', icon: 'users' }, { key: 'events', label: 'Birthdays & anniversaries', icon: 'gift' }]} />
      {tab === 'events' ? <Events /> : (
        <div className="card">
          <div className="flex flex-wrap gap-2 p-3 border-b border-ink-100">
            <SearchBox value={q} onChange={v => { setQ(v); setPage(1) }} className="w-full sm:w-60" placeholder="Name, phone, email, tag" />
            <select className="input w-auto" value={seg} onChange={e => { setSeg(e.target.value); setPage(1) }}>
              <option value="">All guests</option><option value="loyal">Regulars (5+ visits)</option><option value="new">New (last 30 days)</option><option value="inactive">Not visited in 60 days</option><option value="due">With pending dues</option>
            </select>
            <select className="input w-auto" value={sort} onChange={e => setSort(e.target.value)}>
              <option value="recent">Recent visit</option><option value="spent">Top spenders</option><option value="visits">Most visits</option><option value="points">Most points</option><option value="name">Name</option>
            </select>
          </div>
          <DataTable loading={loading} rows={data || []} onRowClick={c => setView(c.id)} columns={[
            { key: 'name', label: 'Customer', render: c => <div className="flex items-center gap-3"><Avatar name={c.name} /><div><p className="font-semibold">{c.name} {c.tags && <Badge tone="brand">{c.tags}</Badge>}</p><p className="text-xs text-ink-500">{c.phone}</p></div></div> },
            { key: 'visits', label: 'Visits', align: 'right' },
            { key: 'total_spent', label: 'Spent', align: 'right', render: c => money0(c.total_spent) },
            { key: 'loyalty_points', label: 'Points', align: 'right', render: c => <span className="font-semibold text-violet-700">{c.loyalty_points}</span> },
            { key: 'last', label: 'Last visit', render: c => <span className="text-xs text-ink-500">{c.last_visit_at ? ago(c.last_visit_at) : 'Never'}</span> },
            { key: 'due', label: 'Due', align: 'right', render: c => +c.due ? <b className="text-red-600">{money(c.due)}</b> : '—' },
          ]} />
          <Pagination meta={meta} onPage={setPage} />
        </div>
      )}
      <CustomerDrawer id={view} onClose={() => setView(null)} onEdit={c => { setView(null); setForm(c) }} onChanged={reload} />
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit customer' : 'New customer'}
        footer={<><button className="btn-secondary" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
        {form && <FormFields fields={FIELDS} values={form} onChange={setForm} />}
      </Modal>
    </div>
  )
}
