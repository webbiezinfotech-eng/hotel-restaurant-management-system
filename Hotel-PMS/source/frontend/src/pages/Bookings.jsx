import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { useBrand } from '../core/brand'
import { money, date, dateShort, addDays, today, nightsBetween } from '../core/format'
import { exportExcel } from '../core/exporter'
import { PageHeader, Tabs, DataTable, Pagination, SearchBox, DateRange, StatusBadge, Badge, Icon, Loading, EmptyState } from '../ui'
import BookingDrawer, { BK_ST } from '../app/BookingDrawer'
import BookingForm, { SOURCES } from '../app/BookingForm'

const SRC = Object.fromEntries(SOURCES.map(([k, l]) => [k, l.split(' (')[0]]))
const BAR = { checked_in: 'bg-brand-600 text-white', confirmed: 'bg-sky-500 text-white', tentative: 'bg-amber-400 text-amber-950', checked_out: 'bg-ink-300 text-ink-800' }

function Calendar({ onOpen, onNew }) {
  const [from, setFrom] = useState(addDays(today(), -2))
  const days = 21
  const { data, loading } = useFetch('/rooms/calendar', { from, days })
  if (loading && !data) return <Loading />
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i))
  const W = 46
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-2 p-3 border-b border-ink-100">
        <button className="btn-secondary btn-sm" onClick={() => setFrom(addDays(from, -7))}><Icon name="chevronLeft" size={14} /></button>
        <button className="btn-secondary btn-sm" onClick={() => setFrom(addDays(today(), -2))}>Today</button>
        <button className="btn-secondary btn-sm" onClick={() => setFrom(addDays(from, 7))}><Icon name="chevronRight" size={14} /></button>
        <input type="date" className="input input-sm w-auto" value={from} onChange={e => setFrom(e.target.value)} />
        <div className="flex-1" />
        <div className="hidden md:flex gap-3 text-[11px] text-ink-600">
          {[['checked_in', 'In house'], ['confirmed', 'Confirmed'], ['tentative', 'Tentative'], ['checked_out', 'Checked out']].map(([k, l]) => <span key={k} className="inline-flex items-center gap-1.5"><span className={`w-3 h-2 rounded-sm ${BAR[k].split(' ')[0]}`} />{l}</span>)}
        </div>
      </div>
      <div className="overflow-x-auto">
        <div style={{ minWidth: 120 + W * days }}>
          <div className="flex sticky top-0 bg-ink-50 border-b border-ink-200 z-10">
            <div className="w-[120px] shrink-0 px-3 py-2 text-[11px] font-bold uppercase text-ink-500">Room</div>
            {dates.map(d => {
              const dt = new Date(d + 'T00:00')
              const isT = d === today()
              const we = [0, 6].includes(dt.getDay())
              return <div key={d} style={{ width: W }} className={`shrink-0 text-center py-1.5 border-l border-ink-200/70 ${isT ? 'bg-brand-50' : we ? 'bg-ink-100/60' : ''}`}><p className="text-[9px] uppercase font-bold text-ink-400">{dt.toLocaleDateString('en-IN', { weekday: 'short' })}</p><p className={`text-xs font-bold ${isT ? 'text-brand-700' : ''}`}>{dt.getDate()}</p></div>
            })}
          </div>
          {data.rooms.map(r => {
            const bs = data.bookings.filter(b => b.room_id === r.id)
            return (
              <div key={r.id} className="flex border-b border-ink-100 relative h-11 group">
                <div className="w-[120px] shrink-0 px-3 flex flex-col justify-center bg-white sticky left-0 z-[5] border-r border-ink-100">
                  <p className="text-sm font-extrabold leading-tight">{r.room_no}</p><p className="text-[10px] text-ink-500 truncate">{r.room_type}</p>
                </div>
                {dates.map(d => (
                  <button key={d} style={{ width: W }} onClick={() => r.status !== 'maintenance' && d >= today() && onNew({ room_id: r.id, check_in_date: d })}
                    className={`shrink-0 border-l border-ink-100 ${d === today() ? 'bg-brand-50/40' : ''} ${r.status === 'maintenance' ? 'bg-[repeating-linear-gradient(45deg,#f1f1ee,#f1f1ee_4px,#fff_4px,#fff_8px)]' : d >= today() ? 'hover:bg-ink-50' : ''}`} />
                ))}
                {bs.map(b => {
                  const start = Math.max(0, nightsBetween(from, b.check_in_date) * (b.check_in_date < from ? -1 : 1))
                  const s = b.check_in_date < from ? 0 : nightsBetween(from, b.check_in_date)
                  const e = Math.min(days, nightsBetween(from, b.check_out_date))
                  if (e <= 0 || s >= days) return null
                  return (
                    <button key={b.id} onClick={() => onOpen(b.id)} title={`${b.guest_name} · ${b.booking_no}`}
                      className={`absolute top-1.5 h-8 rounded-md px-2 text-[11px] font-semibold truncate text-left shadow-sm hover:brightness-95 ${BAR[b.status] || 'bg-ink-200'}`}
                      style={{ left: 120 + s * W + W / 2, width: Math.max(W * (e - s) - 4, 20) }}>
                      {+b.is_vip ? '★ ' : ''}{b.guest_name}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      {data.unassigned.length > 0 && (
        <div className="p-4 border-t border-ink-100 bg-amber-50/50">
          <p className="text-xs font-bold text-amber-800 mb-2">Waiting for a room ({data.unassigned.length})</p>
          <div className="flex flex-wrap gap-2">{data.unassigned.map(b => <button key={b.id} onClick={() => onOpen(b.id)} className="badge bg-white border border-amber-300 text-amber-900 h-7">{b.guest_name} · {b.room_type} · {dateShort(b.check_in_date)}</button>)}</div>
        </div>
      )}
    </div>
  )
}

function List({ onOpen, refreshKey }) {
  const brand = useBrand()
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [status, setStatus] = useState('upcoming')
  const [source, setSource] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const [page, setPage] = useState(1)
  const params = { q: dq, status, source, page, ...(range.from ? { ...range, date_field: 'stay' } : {}), sort: status === 'upcoming' ? 'checkin' : '', k: refreshKey }
  const { data, meta, loading } = useFetch('/bookings', params)
  const exp = async () => {
    const r = await api.get('/bookings', { params: { ...params, per_page: 500, page: 1 } })
    exportExcel({ title: 'Bookings', business: brand.business_name, rows: r.data.data, columns: [{ key: 'booking_no', label: 'Booking' }, { key: 'guest_name', label: 'Guest' }, { key: 'guest_phone', label: 'Phone' }, { key: 'room_no', label: 'Room' }, { key: 'room_type', label: 'Type' }, { key: 'check_in_date', label: 'Check-in' }, { key: 'check_out_date', label: 'Check-out' }, { key: 'nights', label: 'Nights', number: true }, { key: 'source', label: 'Source' }, { key: 'status', label: 'Status' }, { key: 'estimate', label: 'Est. amount', money: true }, { key: 'paid', label: 'Paid', money: true }] })
  }
  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-2 p-3 border-b border-ink-100">
        <SearchBox value={q} onChange={v => { setQ(v); setPage(1) }} className="w-full sm:w-60" placeholder="Booking no, guest, phone, room" />
        <select className="input w-auto" value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
          <option value="upcoming">Upcoming</option><option value="checked_in">In house</option><option value="">All statuses</option>
          {Object.entries(BK_ST).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <select className="input w-auto" value={source} onChange={e => { setSource(e.target.value); setPage(1) }}><option value="">All sources</option>{SOURCES.map(([k, l]) => <option key={k} value={k}>{l.split(' (')[0]}</option>)}</select>
        <DateRange from={range.from} to={range.to} onChange={r => { setRange(r); setPage(1) }} compact />
        <div className="flex-1" /><button className="btn-secondary btn-sm" onClick={exp}><Icon name="download" size={14} />Excel</button>
      </div>
      <DataTable loading={loading} rows={data || []} onRowClick={b => onOpen(b.id)} columns={[
        { key: 'booking_no', label: 'Booking', render: b => <div><p className="font-semibold">{b.booking_no}</p><p className="text-xs text-ink-500">{SRC[b.source]}{b.source_ref && ` · ${b.source_ref}`}</p></div> },
        { key: 'guest_name', label: 'Guest', render: b => <div><p className="font-medium">{b.guest_name} {+b.is_vip ? <Badge tone="brand">VIP</Badge> : null}{+b.is_blacklisted ? <Badge tone="red">Flagged</Badge> : null}</p><p className="text-xs text-ink-500">{b.guest_phone}</p></div> },
        { key: 'room', label: 'Room', render: b => b.room_no ? <span><b>{b.room_no}</b> <span className="text-xs text-ink-500">{b.room_type}</span></span> : <Badge tone="amber">{b.room_type} · unassigned</Badge> },
        { key: 'dates', label: 'Stay', render: b => <span className="text-sm">{dateShort(b.check_in_date)} → {dateShort(b.check_out_date)} <span className="text-xs text-ink-500">· {b.nights}N</span></span> },
        { key: 'pax', label: 'Guests', render: b => `${b.adults}${+b.children ? ` + ${b.children}` : ''}` },
        { key: 'status', label: 'Status', render: b => <StatusBadge status={b.status} map={BK_ST} /> },
        { key: 'estimate', label: 'Amount', align: 'right', render: b => <div><p className="font-semibold">{money(b.estimate)}</p><p className="text-[11px] text-ink-500">paid {money(b.paid)}</p></div> },
      ]} empty={<EmptyState compact icon="calendar" title="No bookings match" />} />
      <Pagination meta={meta} onPage={setPage} />
    </div>
  )
}

export default function Bookings() {
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState('calendar')
  const [open, setOpen] = useState(null)
  const [form, setForm] = useState(null)
  const [key, setKey] = useState(0)
  useEffect(() => { if (params.get('new')) { setForm({}); setParams({}) } }, [params]) // eslint-disable-line
  return (
    <div>
      <PageHeader title="Bookings & reservations" subtitle="Calendar view of every room, plus a searchable list of all reservations"
        actions={<button className="btn-primary" onClick={() => setForm({})}><Icon name="plus" size={16} />New booking</button>} />
      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ key: 'calendar', label: 'Calendar', icon: 'calendar' }, { key: 'list', label: 'List', icon: 'menu' }]} />
      {tab === 'calendar' ? <Calendar key={key} onOpen={setOpen} onNew={setForm} /> : <List onOpen={setOpen} refreshKey={key} />}
      <BookingDrawer id={open} onClose={() => setOpen(null)} onChanged={() => setKey(k => k + 1)} />
      <BookingForm open={!!form} initial={form || {}} onClose={() => setForm(null)} onSaved={b => { setKey(k => k + 1); setOpen(b.id) }} />
    </div>
  )
}
