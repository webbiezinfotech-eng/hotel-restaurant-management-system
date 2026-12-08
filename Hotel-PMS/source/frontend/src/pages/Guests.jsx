import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg, fileUrl } from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { useAuth } from '../core/auth'
import { useBrand } from '../core/brand'
import { money, money0, date, dateShort, ago } from '../core/format'
import { exportExcel } from '../core/exporter'
import { PageHeader, DataTable, Pagination, SearchBox, Avatar, Badge, Modal, Loading, StatCard, Icon, KeyVal, StatusBadge, confirm } from '../ui'
import { FormFields } from '../ui/CrudPage'
import BookingDrawer, { BK_ST } from '../app/BookingDrawer'
import { ID_TYPES } from '../app/BookingForm'

const FIELDS = [
  { name: 'name', label: 'Full name', required: true }, { name: 'phone', label: 'Mobile' },
  { name: 'email', label: 'Email' }, { name: 'gender', label: 'Gender', type: 'select', options: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'other', label: 'Other' }] },
  { name: 'dob', label: 'Date of birth', type: 'date' }, { name: 'nationality', label: 'Nationality', default: 'Indian' },
  { name: 'address', label: 'Address', type: 'textarea', rows: 2 },
  { name: 'city', label: 'City' }, { name: 'state', label: 'State' },
  { name: 'id_type', label: 'ID type', type: 'select', options: ID_TYPES.map(t => ({ value: t, label: t })) }, { name: 'id_number', label: 'ID number' },
  { name: 'id_image', label: 'ID proof photo', type: 'image', folder: 'guests' },
  { name: 'company', label: 'Company' }, { name: 'gstin', label: 'Company GSTIN' },
  { name: 'is_vip', label: 'VIP guest', type: 'toggle', default: 0 },
  { name: 'notes', label: 'Preferences / notes', type: 'textarea', rows: 2 },
]

function GuestDrawer({ id, onClose, onEdit, onChanged, onOpenBooking }) {
  const { can } = useAuth()
  const { data: g, loading, reload } = useFetch(id ? `/guests/${id}` : null)
  const flag = async on => {
    const reason = on ? await confirm({ title: `Flag ${g.name}?`, message: 'Staff will see a warning when booking this guest. Visible only to managers.', input: true, required: true, label: 'Reason', danger: true, confirmText: 'Flag guest' }) : true
    if (!reason) return
    try { const r = await api.post(`/guests/${g.id}/flag`, { flagged: on, reason: on ? reason : '' }); toast.success(r.data.message); reload(); onChanged() } catch (e) { toast.error(errMsg(e)) }
  }
  return (
    <Modal open={!!id} onClose={onClose} side size="md" title="Guest profile"
      footer={g && <>
        {can('guest_flag') && (+g.is_blacklisted ? <button className="btn-secondary mr-auto" onClick={() => flag(false)}>Remove flag</button> : <button className="btn-danger-soft mr-auto" onClick={() => flag(true)}><Icon name="ban" size={15} />Flag guest</button>)}
        <button className="btn-primary" onClick={() => onEdit(g)}><Icon name="edit" size={15} />Edit</button>
      </>}>
      {loading || !g ? <Loading /> : (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar name={g.name} size={52} />
            <div><p className="text-lg font-bold">{g.name} {+g.is_vip ? <Badge tone="brand">VIP</Badge> : null}</p><p className="text-sm text-ink-500">{g.phone}{g.email && ` · ${g.email}`}</p></div>
          </div>
          {+g.is_blacklisted ? <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800"><b>Flagged guest.</b> {g.blacklist_reason || 'Reason visible to managers only.'}</div> : null}
          <div className="grid grid-cols-3 gap-3">
            <div className="card p-3 text-center"><p className="text-xs text-ink-500">Stays</p><p className="text-xl font-extrabold">{g.total_stays}</p></div>
            <div className="card p-3 text-center"><p className="text-xs text-ink-500">Nights</p><p className="text-xl font-extrabold">{g.total_nights}</p></div>
            <div className="card p-3 text-center"><p className="text-xs text-ink-500">Spent</p><p className="text-xl font-extrabold">{money0(g.total_spent)}</p></div>
          </div>
          <div className="card p-4 divide-y divide-ink-100 text-sm">
            <KeyVal k="Nationality" v={g.nationality || '—'} />
            <KeyVal k="Address" v={[g.address, g.city, g.state].filter(Boolean).join(', ') || '—'} />
            <KeyVal k="ID proof" v={g.id_number ? `${g.id_type} · ${g.id_number}` : '—'} />
            <KeyVal k="Company" v={g.company ? `${g.company}${g.gstin ? ` · ${g.gstin}` : ''}` : '—'} />
            <KeyVal k="Last stay" v={g.last_stay_at ? ago(g.last_stay_at) : '—'} />
          </div>
          {g.id_image && <a href={fileUrl(g.id_image)} target="_blank" rel="noreferrer"><img src={fileUrl(g.id_image)} alt="ID" className="rounded-lg border border-ink-200 max-h-40" /></a>}
          {g.notes && <p className="text-sm text-ink-600"><Icon name="info" size={13} className="inline -mt-0.5" /> {g.notes}</p>}
          <div>
            <p className="label">Stay history</p>
            {g.stays.map(s => (
              <button key={s.id} onClick={() => onOpenBooking(s.id)} className="w-full flex items-center justify-between text-sm py-2 border-b border-ink-100 text-left hover:bg-ink-50">
                <span>{dateShort(s.check_in_date)} → {dateShort(s.check_out_date)} <span className="text-xs text-ink-500">· Room {s.room_no || '—'} · {s.booking_no}</span></span>
                <span className="flex items-center gap-2"><StatusBadge status={s.status} map={BK_ST} />{s.invoice_total && <b>{money(s.invoice_total)}</b>}</span>
              </button>
            ))}
            {!g.stays.length && <p className="text-xs text-ink-400">No stays yet</p>}
          </div>
        </div>
      )}
    </Modal>
  )
}

export default function Guests() {
  const brand = useBrand()
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const { data, meta, loading, reload } = useFetch('/guests', { q: dq, filter, page })
  const [form, setForm] = useState(null)
  const [view, setView] = useState(null)
  const [bk, setBk] = useState(null)
  const save = async () => {
    try { const r = form.id ? await api.put(`/guests/${form.id}`, form) : await api.post('/guests', form); toast.success(r.data.message); setForm(null); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const s = meta?.stats || {}
  return (
    <div>
      <PageHeader title="Guests" subtitle="Guest records with ID proof, stay history and preferences"
        actions={<>
          <button className="btn-secondary" onClick={async () => { const r = await api.get('/guests', { params: { per_page: 500, q: dq, filter } }); exportExcel({ title: 'Guests', business: brand.business_name, rows: r.data.data, columns: [{ key: 'name', label: 'Name' }, { key: 'phone', label: 'Mobile' }, { key: 'email', label: 'Email' }, { key: 'city', label: 'City' }, { key: 'nationality', label: 'Nationality' }, { key: 'id_type', label: 'ID type' }, { key: 'id_number', label: 'ID number' }, { key: 'total_stays', label: 'Stays', number: true }, { key: 'total_spent', label: 'Spent', money: true }] }) }}><Icon name="download" size={16} />Excel</button>
          <button className="btn-primary" onClick={() => setForm({ nationality: 'Indian', id_type: 'Aadhaar', is_vip: 0 })}><Icon name="plus" size={16} />Add guest</button>
        </>} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <StatCard label="Guest records" value={s.total ?? '—'} icon="users" tone="brand" />
        <StatCard label="Repeat guests" value={s.repeat_guests ?? '—'} icon="heart" tone="green" onClick={() => setFilter('repeat')} />
        <StatCard label="VIP" value={s.vip ?? '—'} icon="star" tone="amber" onClick={() => setFilter('vip')} />
        <StatCard label="Flagged" value={s.flagged ?? '—'} icon="ban" tone="red" onClick={() => setFilter('flagged')} />
      </div>
      <div className="card">
        <div className="flex flex-wrap gap-2 p-3 border-b border-ink-100">
          <SearchBox value={q} onChange={v => { setQ(v); setPage(1) }} className="w-full sm:w-64" placeholder="Name, mobile, ID no, company, city" />
          {[['', 'All'], ['inhouse', 'In house'], ['repeat', 'Repeat'], ['vip', 'VIP'], ['foreign', 'Foreign nationals'], ['flagged', 'Flagged']].map(([k, l]) => <button key={k} className={`chip ${filter === k ? 'chip-active' : ''}`} onClick={() => { setFilter(k); setPage(1) }}>{l}</button>)}
        </div>
        <DataTable loading={loading} rows={data || []} onRowClick={g => setView(g.id)} columns={[
          { key: 'name', label: 'Guest', render: g => <div className="flex items-center gap-3"><Avatar name={g.name} /><div><p className="font-semibold">{g.name} {+g.is_vip ? <Badge tone="brand">VIP</Badge> : null} {+g.is_blacklisted ? <Badge tone="red">Flagged</Badge> : null}</p><p className="text-xs text-ink-500">{g.phone}</p></div></div> },
          { key: 'city', label: 'From', render: g => <span>{g.city || '—'}{g.nationality && g.nationality !== 'Indian' && <span className="text-xs text-ink-500"> · {g.nationality}</span>}</span> },
          { key: 'id', label: 'ID proof', render: g => g.id_number ? <span className="text-xs">{g.id_type} · {g.id_number}</span> : <span className="text-xs text-amber-600">Not recorded</span> },
          { key: 'total_stays', label: 'Stays', align: 'right' },
          { key: 'total_spent', label: 'Spent', align: 'right', render: g => money0(g.total_spent) },
          { key: 'last', label: 'Last stay', render: g => <span className="text-xs text-ink-500">{g.last_stay_at ? date(g.last_stay_at) : '—'}</span> },
        ]} />
        <Pagination meta={meta} onPage={setPage} />
      </div>
      <GuestDrawer id={view} onClose={() => setView(null)} onEdit={g => { setView(null); setForm(g) }} onChanged={reload} onOpenBooking={setBk} />
      <BookingDrawer id={bk} onClose={() => setBk(null)} />
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit guest' : 'New guest'} size="lg"
        footer={<><button className="btn-secondary" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
        {form && <FormFields fields={FIELDS} values={form} onChange={setForm} />}
      </Modal>
    </div>
  )
}
