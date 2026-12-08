import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce, loadAppSettings } from '../core/hooks'
import { useAuth } from '../core/auth'
import { useBrand } from '../core/brand'
import { money, dateTime, today, titleCase } from '../core/format'
import { exportExcel, exportPdf } from '../core/exporter'
import { PageHeader, DataTable, Pagination, SearchBox, DateRange, StatusBadge, Badge, Modal, Loading, KeyVal, Icon, Field, Dropdown, StatCard, confirm } from '../ui'
import { printBill } from '../app/printing'

export const PAY_ST = { paid: ['green', 'Paid'], partial: ['amber', 'Partly paid'], unpaid: ['red', 'Unpaid'], refunded: ['violet', 'Refunded'], cancelled: ['gray', 'Cancelled'] }
const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' }

export function BillDrawer({ id, onClose, onChanged }) {
  const { can } = useAuth()
  const brand = useBrand()
  const { data: b, loading, reload } = useFetch(id ? `/bills/${id}` : null)
  const [modal, setModal] = useState(null)
  const [f, setF] = useState({})

  const run = async (fn) => { try { const r = await fn(); toast.success(r.data.message || 'Saved'); setModal(null); reload(); onChanged?.() } catch (e) { toast.error(errMsg(e)) } }
  const cancel = async () => {
    const reason = await confirm({ title: `Cancel bill ${b.bill_no}?`, message: 'The bill will be voided, stock restored and loyalty points reversed. This is recorded in the activity log.', input: true, required: true, label: 'Reason', danger: true, confirmText: 'Cancel bill' })
    if (reason) run(() => api.post(`/bills/${b.id}/cancel`, { reason }))
  }
  const share = () => {
    if (!b.customer_phone) { toast.error('No customer phone on this bill'); return }
    const lines = [`*${brand.business_name}*`, `Bill ${b.bill_no} · ${dateTime(b.created_at)}`, '', ...b.items.map(i => `${+i.qty} × ${i.name}${i.variant_name ? ` (${i.variant_name})` : ''} — ${money(i.line_total)}`), '', `*Total: ${money(b.grand_total)}*`, +b.due_amount ? `Balance due: ${money(b.due_amount)}` : 'Paid — thank you!', brand.footer_note || '']
    window.open(`https://wa.me/91${String(b.customer_phone).replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank')
  }

  return (
    <Modal open={!!id} onClose={onClose} side size="md" title={b ? `Bill ${b.bill_no}` : 'Bill'} subtitle={b ? dateTime(b.created_at) : ''}
      footer={b && <>
        {b.status === 'active' && can('bill_cancel') && <Dropdown align="left" trigger={<button className="btn-ghost mr-auto"><Icon name="more" />More</button>} items={[
          { label: 'Refund amount', icon: 'arrowLeft', onClick: () => { setF({ amount: '', mode: 'cash', reason: '' }); setModal('refund') } },
          { label: 'Cancel (void) bill', icon: 'ban', danger: true, onClick: cancel },
        ]} />}
        <button className="btn-secondary" onClick={share}><Icon name="message" size={15} />WhatsApp</button>
        {b.status === 'active' && +b.due_amount > 0 && can('billing') && <button className="btn-success" onClick={() => { setF({ amount: b.due_amount, mode: 'cash' }); setModal('pay') }}>Collect {money(b.due_amount)}</button>}
        <button className="btn-primary" onClick={async () => printBill(b, await loadAppSettings(), brand)}><Icon name="printer" size={15} />Print</button>
      </>}>
      {loading && !b ? <Loading /> : b && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={b.status === 'cancelled' ? 'cancelled' : b.payment_status} map={PAY_ST} />
            <Badge>{TYPE[b.order_type]}{b.table_name && ` · Table ${b.table_name}`}</Badge>
            <Badge>{b.order_no}</Badge>
          </div>
          {b.status === 'cancelled' && <p className="text-sm text-red-600">Cancelled by {b.cancelled_by_name} on {dateTime(b.cancelled_at)} — {b.cancel_reason}</p>}
          <div className="card p-4">
            <p className="text-xs text-ink-500">Customer</p>
            <p className="font-semibold">{b.customer_name || b.order_customer || 'Walk-in guest'} {b.customer_phone && <span className="text-ink-500 font-normal">· {b.customer_phone}</span>}</p>
            {b.customer_points !== null && b.customer_points !== undefined && <p className="text-xs text-violet-700 mt-1">Loyalty balance {b.customer_points} pts · earned {b.points_earned} on this bill</p>}
          </div>
          <div className="card divide-y divide-ink-100">
            {b.items.map(i => (
              <div key={i.id} className="flex justify-between px-4 py-2 text-sm">
                <span>{+i.qty} × {i.name}{i.variant_name && <span className="text-ink-500"> ({i.variant_name})</span>}{i.addons?.length > 0 && <span className="text-xs text-ink-500"> + {i.addons.map(a => a.name).join(', ')}</span>}</span>
                <span className="tabular-nums">{money(i.line_total)}</span>
              </div>
            ))}
          </div>
          <div className="px-1">
            <KeyVal k="Subtotal" v={money(b.subtotal)} />
            {+b.discount_amount > 0 && <KeyVal k={`Discount ${b.coupon_code ? `(${b.coupon_code})` : b.discount_type === 'percent' ? `(${+b.discount_value}%)` : ''}`} v={`−${money(b.discount_amount)}`} />}
            {+b.service_charge > 0 && <KeyVal k="Service charge" v={money(b.service_charge)} />}
            {+b.packaging_charge > 0 && <KeyVal k="Packaging" v={money(b.packaging_charge)} />}
            {+b.delivery_charge > 0 && <KeyVal k="Delivery" v={money(b.delivery_charge)} />}
            <KeyVal k={`CGST ${(+b.tax_rate / 2)}% + SGST ${(+b.tax_rate / 2)}%`} v={money(b.tax_total)} />
            {+b.round_off !== 0 && <KeyVal k="Round off" v={money(b.round_off)} />}
            <KeyVal k="Grand total" v={money(b.grand_total)} strong />
            {+b.refund_amount > 0 && <KeyVal k="Refunded" v={<span className="text-violet-700">−{money(b.refund_amount)}</span>} />}
            {+b.due_amount > 0 && <KeyVal k="Balance due" v={<span className="text-red-600">{money(b.due_amount)}</span>} strong />}
          </div>
          <div>
            <p className="label">Payments</p>
            {b.payments.map(p => (
              <div key={p.id} className="flex justify-between text-sm py-1.5 border-b border-ink-100">
                <span>{p.kind === 'refund' ? <Badge tone="violet">Refund</Badge> : null} {titleCase(p.mode)} <span className="text-xs text-ink-400">· {dateTime(p.created_at)} · {p.user_name}{p.reference ? ` · ${p.reference}` : ''}</span></span>
                <b className={p.kind === 'refund' ? 'text-violet-700' : ''}>{p.kind === 'refund' ? '−' : ''}{money(p.amount)}</b>
              </div>
            ))}
            {!b.payments.length && <p className="text-xs text-ink-400">No payment received yet</p>}
          </div>
          <p className="text-xs text-ink-400">Billed by {b.cashier}{b.waiter_name && ` · served by ${b.waiter_name}`}</p>
        </div>
      )}
      <Modal open={modal === 'pay'} onClose={() => setModal(null)} size="sm" title="Collect balance"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-success" onClick={() => run(() => api.post(`/bills/${b.id}/payment`, f))}>Save payment</button></>}>
        <div className="space-y-4">
          <Field label="Amount"><input type="number" className="input" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Mode"><select className="input" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}>{['cash', 'upi', 'card', 'wallet', 'other'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select></Field>
          <Field label="Reference (optional)"><input className="input" value={f.reference || ''} onChange={e => setF({ ...f, reference: e.target.value })} placeholder="UPI txn id" /></Field>
        </div>
      </Modal>
      <Modal open={modal === 'refund'} onClose={() => setModal(null)} size="sm" title="Refund"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-danger" onClick={() => run(() => api.post(`/bills/${b.id}/refund`, f))}>Refund</button></>}>
        <div className="space-y-4">
          <Field label="Refund amount" hint={b ? `Up to ${money(+b.paid_amount - +b.refund_amount)}` : ''}><input type="number" className="input" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Refund via"><select className="input" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}>{['cash', 'upi', 'card', 'other'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select></Field>
          <Field label="Reason" required><input className="input" value={f.reason || ''} onChange={e => setF({ ...f, reason: e.target.value })} /></Field>
        </div>
      </Modal>
    </Modal>
  )
}

export default function Bills() {
  const brand = useBrand()
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [range, setRange] = useState({ from: today(), to: today() })
  const [ps, setPs] = useState('')
  const [mode, setMode] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(null)
  const params = { q: dq, ...range, payment_status: ps, mode, type, page, ...(ps === 'due' ? { all_dates: 1 } : {}) }
  const { data, meta, loading, reload } = useFetch('/bills', params)

  const exp = async kind => {
    const r = await api.get('/bills', { params: { ...params, per_page: 500, page: 1 } })
    const cols = [{ key: 'bill_no', label: 'Bill' }, { key: 'created_at', label: 'Date' }, { key: 'order_type', label: 'Type' }, { key: 'customer_name', label: 'Customer' }, { key: 'subtotal', label: 'Subtotal', money: true }, { key: 'discount_amount', label: 'Discount', money: true }, { key: 'tax_total', label: 'GST', money: true }, { key: 'grand_total', label: 'Total', money: true }, { key: 'modes', label: 'Paid via' }, { key: 'payment_status', label: 'Status' }]
    ;(kind === 'pdf' ? exportPdf : exportExcel)({ title: `Bills ${range.from} to ${range.to}`, columns: cols, rows: r.data.data, business: brand.business_name, filename: `bills-${range.from}-${range.to}` })
  }

  return (
    <div>
      <PageHeader title="Bills" subtitle="Every invoice — search, reprint, collect dues, refund or cancel"
        actions={<Dropdown trigger={<button className="btn-secondary"><Icon name="download" size={16} />Export</button>} items={[{ label: 'Excel (.xlsx)', icon: 'download', onClick: () => exp('xlsx') }, { label: 'PDF', icon: 'printer', onClick: () => exp('pdf') }]} />} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        <StatCard label="Net sales (after refunds)" value={money(meta?.summary?.net)} icon="receipt" tone="brand" />
        <StatCard label="Bills" value={meta?.summary?.count ?? '—'} icon="orders" />
        <StatCard label="Outstanding in view" value={money(meta?.summary?.due)} icon="alert" tone="amber" onClick={() => setPs('due')} />
      </div>
      <div className="card">
        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-ink-100">
          <SearchBox value={q} onChange={v => { setQ(v); setPage(1) }} className="w-full sm:w-56" placeholder="Bill no, guest, phone" />
          <select className="input w-auto" value={ps} onChange={e => { setPs(e.target.value); setPage(1) }}>
            <option value="">All payments</option><option value="paid">Paid</option><option value="partial">Partly paid</option><option value="unpaid">Unpaid</option><option value="due">Any due (all dates)</option><option value="refunded">Refunded</option>
          </select>
          <select className="input w-auto" value={mode} onChange={e => { setMode(e.target.value); setPage(1) }}>
            <option value="">All modes</option>{['cash', 'upi', 'card', 'wallet', 'loyalty'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}
          </select>
          <select className="input w-auto" value={type} onChange={e => { setType(e.target.value); setPage(1) }}>
            <option value="">All types</option>{Object.entries(TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {ps !== 'due' && <DateRange from={range.from} to={range.to} onChange={r => { setRange(r); setPage(1) }} />}
        </div>
        <DataTable loading={loading} rows={data || []} onRowClick={b => setOpen(b.id)} rowClass={b => (b.status === 'cancelled' ? 'opacity-60' : '')} columns={[
          { key: 'bill_no', label: 'Bill', render: b => <div><p className="font-semibold text-ink-900">{b.bill_no}</p><p className="text-xs text-ink-500">{dateTime(b.created_at)}</p></div> },
          { key: 'type', label: 'Type', render: b => <span>{TYPE[b.order_type]}{b.table_name && <b> · {b.table_name}</b>}</span> },
          { key: 'customer', label: 'Customer', render: b => b.customer_name || b.order_customer || <span className="text-ink-400">Walk-in</span> },
          { key: 'modes', label: 'Paid via', render: b => <span className="text-xs uppercase font-semibold text-ink-600">{(b.modes || '—').replace(/,/g, ' + ')}</span> },
          { key: 'cashier', label: 'Cashier', render: b => <span className="text-xs">{b.cashier}</span> },
          { key: 'status', label: 'Status', render: b => <StatusBadge status={b.status === 'cancelled' ? 'cancelled' : b.payment_status} map={PAY_ST} /> },
          { key: 'grand_total', label: 'Amount', align: 'right', render: b => <div><b>{money(b.grand_total)}</b>{+b.due_amount > 0 && <p className="text-[11px] text-red-600">Due {money(b.due_amount)}</p>}</div> },
        ]} />
        <Pagination meta={meta} onPage={setPage} />
      </div>
      <BillDrawer id={open} onClose={() => setOpen(null)} onChanged={reload} />
    </div>
  )
}
