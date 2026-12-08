import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { useBrand } from '../core/brand'
import { money, date, dateTime, titleCase, today, ymd } from '../core/format'
import { exportExcel, exportPdf } from '../core/exporter'
import { PageHeader, Tabs, DataTable, Pagination, SearchBox, DateRange, Badge, StatCard, Icon, Dropdown, EmptyState } from '../ui'
import BookingDrawer from '../app/BookingDrawer'

const monthStart = () => { const n = new Date(); return ymd(new Date(n.getFullYear(), n.getMonth(), 1)) }

function Invoices({ dueOnly, onOpen }) {
  const brand = useBrand()
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [range, setRange] = useState(dueOnly ? { from: '2000-01-01', to: today() } : { from: monthStart(), to: today() })
  const [page, setPage] = useState(1)
  const params = { q: dq, ...range, page, due: dueOnly ? 1 : '' }
  const { data, meta, loading } = useFetch('/invoices', params)
  const exp = async kind => {
    const r = await api.get('/invoices', { params: { ...params, per_page: 500, page: 1 } })
    ;(kind === 'pdf' ? exportPdf : exportExcel)({ title: dueOnly ? 'Pending invoices' : 'Invoices', business: brand.business_name, rows: r.data.data, columns: [{ key: 'invoice_no', label: 'Invoice' }, { key: 'created_at', label: 'Date' }, { key: 'guest_name', label: 'Guest' }, { key: 'room_no', label: 'Room' }, { key: 'nights', label: 'Nights', number: true }, { key: 'room_charges', label: 'Room', money: true }, { key: 'service_charges', label: 'Services', money: true }, { key: 'total_tax', label: 'GST', money: true }, { key: 'grand_total', label: 'Total', money: true }, { key: 'paid', label: 'Paid', money: true }, { key: 'balance', label: 'Balance', money: true }] })
  }
  return (
    <>
      <div className="grid sm:grid-cols-3 gap-4 mb-5">
        <StatCard label={dueOnly ? 'Invoices with balance' : 'Invoiced'} value={money(meta?.summary?.total)} icon="receipt" tone="brand" hint={`${meta?.total ?? 0} invoices`} />
        <StatCard label="GST" value={money(meta?.summary?.tax)} icon="percent" tone="violet" />
        <StatCard label="Balance outstanding" value={money(meta?.summary?.due)} icon="alert" tone="red" />
      </div>
      <div className="card">
        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-ink-100">
          <SearchBox value={q} onChange={v => { setQ(v); setPage(1) }} className="w-full sm:w-56" placeholder="Invoice, guest, booking, room" />
          {!dueOnly && <DateRange from={range.from} to={range.to} onChange={r => { setRange(r); setPage(1) }} />}
          <div className="flex-1" />
          <Dropdown trigger={<button className="btn-secondary btn-sm"><Icon name="download" size={14} />Export</button>} items={[{ label: 'Excel', icon: 'download', onClick: () => exp('xlsx') }, { label: 'PDF', icon: 'printer', onClick: () => exp('pdf') }]} />
        </div>
        <DataTable loading={loading} rows={data || []} onRowClick={i => onOpen(i.booking_id)} columns={[
          { key: 'invoice_no', label: 'Invoice', render: i => <div><p className="font-semibold">{i.invoice_no}</p><p className="text-xs text-ink-500">{dateTime(i.created_at)}</p></div> },
          { key: 'guest_name', label: 'Guest', render: i => <div><p>{i.guest_name}</p><p className="text-xs text-ink-500">Room {i.room_no} · {i.booking_no}</p></div> },
          { key: 'stay', label: 'Stay', render: i => <span className="text-xs">{date(i.check_in_date)} → {date(i.check_out_date)} · {i.nights}N</span> },
          { key: 'total_tax', label: 'GST', align: 'right', render: i => money(i.total_tax) },
          { key: 'grand_total', label: 'Total', align: 'right', render: i => <b>{money(i.grand_total)}</b> },
          { key: 'balance', label: 'Balance', align: 'right', render: i => +i.balance > 0.009 ? <b className="text-red-600">{money(i.balance)}</b> : <Badge tone="green">Paid</Badge> },
        ]} empty={<EmptyState compact icon="receipt" title={dueOnly ? 'No pending balances — all invoices are settled' : 'No invoices in this period'} />} />
        <Pagination meta={meta} onPage={setPage} />
      </div>
    </>
  )
}

function Payments({ onOpen }) {
  const brand = useBrand()
  const [range, setRange] = useState({ from: today(), to: today() })
  const [mode, setMode] = useState('')
  const [kind, setKind] = useState('')
  const [page, setPage] = useState(1)
  const params = { ...range, mode, kind, page }
  const { data, meta, loading } = useFetch('/payments', params)
  const s = meta?.summary || {}
  return (
    <>
      <div className="grid sm:grid-cols-3 gap-4 mb-5">
        <StatCard label="Received" value={money(s.received)} icon="arrowDown" tone="green" />
        <StatCard label="Refunded" value={money(s.refunded)} icon="arrowUp" tone="violet" />
        <StatCard label="Net collection" value={money((+s.received || 0) - (+s.refunded || 0))} icon="wallet" tone="brand" />
      </div>
      <div className="card">
        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-ink-100">
          <DateRange from={range.from} to={range.to} onChange={r => { setRange(r); setPage(1) }} />
          <select className="input w-auto" value={mode} onChange={e => setMode(e.target.value)}><option value="">All modes</option>{['cash', 'upi', 'card', 'bank', 'other'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select>
          <select className="input w-auto" value={kind} onChange={e => setKind(e.target.value)}><option value="">All types</option><option value="advance">Advance</option><option value="payment">Payment</option><option value="refund">Refund</option></select>
          <div className="flex-1" />
          <button className="btn-secondary btn-sm" onClick={async () => { const r = await api.get('/payments', { params: { ...params, per_page: 500, page: 1 } }); exportExcel({ title: 'Payments', business: brand.business_name, rows: r.data.data, columns: [{ key: 'paid_at', label: 'Date' }, { key: 'booking_no', label: 'Booking' }, { key: 'guest_name', label: 'Guest' }, { key: 'room_no', label: 'Room' }, { key: 'kind', label: 'Type' }, { key: 'mode', label: 'Mode' }, { key: 'reference', label: 'Reference' }, { key: 'amount', label: 'Amount', money: true }, { key: 'user_name', label: 'By' }] }) }}><Icon name="download" size={14} />Excel</button>
        </div>
        <DataTable loading={loading} rows={data || []} onRowClick={p => onOpen(p.booking_id)} columns={[
          { key: 'paid_at', label: 'When', render: p => <span className="text-xs">{dateTime(p.paid_at)}</span> },
          { key: 'guest', label: 'Guest', render: p => <div><p>{p.guest_name}</p><p className="text-xs text-ink-500">{p.booking_no}{p.room_no && ` · Room ${p.room_no}`}</p></div> },
          { key: 'kind', label: 'Type', render: p => <Badge tone={p.kind === 'refund' ? 'violet' : p.kind === 'advance' ? 'blue' : 'green'}>{titleCase(p.kind)}</Badge> },
          { key: 'mode', label: 'Mode', render: p => <span className="text-xs font-semibold uppercase">{p.mode}</span> },
          { key: 'reference', label: 'Reference', render: p => <span className="text-xs text-ink-500">{p.reference || p.note || '—'}</span> },
          { key: 'user_name', label: 'By', render: p => <span className="text-xs">{p.user_name}</span> },
          { key: 'amount', label: 'Amount', align: 'right', render: p => <b className={p.kind === 'refund' ? 'text-violet-700' : ''}>{p.kind === 'refund' ? '−' : ''}{money(p.amount)}</b> },
        ]} />
        <Pagination meta={meta} onPage={setPage} />
      </div>
    </>
  )
}

export default function Billing() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'invoices'
  const [open, setOpen] = useState(null)
  return (
    <div>
      <PageHeader title="Billing & payments" subtitle="Invoices issued at check-out, money received and balances still pending" />
      <Tabs value={tab} onChange={t => setParams({ tab: t })} className="mb-5" tabs={[{ key: 'invoices', label: 'Invoices', icon: 'receipt' }, { key: 'payments', label: 'Payments received', icon: 'wallet' }, { key: 'due', label: 'Pending balances', icon: 'alert' }]} />
      {tab === 'invoices' && <Invoices key="i" onOpen={setOpen} />}
      {tab === 'due' && <Invoices key="d" dueOnly onOpen={setOpen} />}
      {tab === 'payments' && <Payments onOpen={setOpen} />}
      <BookingDrawer id={open} onClose={() => setOpen(null)} />
    </div>
  )
}
