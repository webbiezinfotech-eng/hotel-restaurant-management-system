import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce, loadAppSettings } from '../core/hooks'
import { useAuth } from '../core/auth'
import { money, time, dateTime, minutesSince, titleCase, today } from '../core/format'
import { PageHeader, Tabs, Icon, Badge, Loading, Modal, StatusBadge, DataTable, Pagination, SearchBox, DateRange, EmptyState, confirm, VegMark } from '../ui'
import SettleModal from '../app/SettleModal'
import { printKot } from '../app/printing'

export const ORDER_ST = {
  pending: ['amber', 'Awaiting approval'], new: ['blue', 'New'], preparing: ['violet', 'Preparing'], ready: ['green', 'Ready'],
  served: ['dark', 'Served'], completed: ['gray', 'Completed'], cancelled: ['red', 'Cancelled'],
}
const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' }
const KOT_ST = { pending: ['amber', 'Awaiting approval'], new: ['blue', 'New'], preparing: ['violet', 'Cooking'], ready: ['green', 'Ready'], served: ['gray', 'Served'], cancelled: ['red', 'Cancelled'] }

export function OrderDrawer({ id, onClose, onChanged }) {
  const { can } = useAuth()
  const nav = useNavigate()
  const { data: o, loading, reload } = useFetch(id ? `/orders/${id}` : null)
  const [settle, setSettle] = useState(null)
  const [splitSel, setSplitSel] = useState(null)
  const open = o && ['pending', 'new', 'preparing', 'ready', 'served'].includes(o.status)

  const run = async (fn, after) => { try { const r = await fn(); toast.success(r.data.message); reload(); onChanged?.(); after?.() } catch (e) { toast.error(errMsg(e)) } }
  const cancelItem = async it => {
    const reason = await confirm({ title: `Cancel ${it.name}?`, input: true, required: true, label: 'Reason', danger: true, confirmText: 'Cancel item' })
    if (reason) run(() => api.post(`/orders/${o.id}/items/${it.id}/cancel`, { reason }))
  }
  const cancelOrder = async () => {
    const reason = await confirm({ title: 'Cancel the whole order?', input: true, required: true, label: 'Reason', danger: true, confirmText: 'Cancel order' })
    if (reason) run(() => api.post(`/orders/${o.id}/cancel`, { reason }), onClose)
  }

  return (
    <Modal open={!!id} onClose={onClose} side size="md" title={o ? `${o.order_no}` : 'Order'} subtitle={o ? `${TYPE[o.order_type]}${o.table_name ? ' · Table ' + o.table_name : ''} · ${dateTime(o.created_at)}` : ''}
      footer={open && <>
        {can(['orders', 'bill_cancel']) && <button className="btn-danger-soft mr-auto" onClick={cancelOrder}>Cancel order</button>}
        {o.items.some(i => i.status === 'active') && can('billing') && <button className="btn-secondary" onClick={() => setSplitSel([])}><Icon name="split" size={15} />Split bill</button>}
        {can('pos') && <button className="btn-secondary" onClick={() => nav(`/pos?order=${o.id}`)}><Icon name="plus" size={15} />Add items</button>}
        {can('billing') && o.status !== 'pending' && <button className="btn-primary" onClick={() => setSettle(o)}><Icon name="receipt" size={15} />Bill</button>}
      </>}>
      {loading && !o ? <Loading /> : o && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={o.status} map={ORDER_ST} />
            {o.source === 'qr' && <Badge tone="amber"><Icon name="qr" size={11} />QR order</Badge>}
            {o.customer_name && <Badge>{o.customer_name}{o.customer_phone && ` · ${o.customer_phone}`}</Badge>}
            {o.waiter_name && <Badge>Waiter: {o.waiter_name}</Badge>}
          </div>
          {o.delivery_address && <p className="text-sm"><Icon name="home" size={14} className="inline -mt-0.5 mr-1" />{o.delivery_address}</p>}
          {o.kots.some(k => k.status === 'pending') && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-center gap-3">
              <Icon name="qr" className="text-amber-700" />
              <p className="flex-1 text-sm text-amber-900">Guest ordered from the QR menu. Accept to send it to the kitchen.</p>
              <button className="btn-danger-soft btn-sm" onClick={() => run(() => api.post(`/orders/${o.id}/accept`, { action: 'reject' }))}>Reject</button>
              <button className="btn-success btn-sm" onClick={() => run(() => api.post(`/orders/${o.id}/accept`, {}))}>Accept</button>
            </div>
          )}
          {o.kots.map(k => {
            const its = o.items.filter(i => i.kot_id === k.id)
            return (
              <div key={k.id} className="card">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-ink-100">
                  <span className="text-xs font-bold text-ink-600">KOT #{k.kot_no} · {time(k.created_at)}{k.note && <span className="font-normal text-ink-500"> · {k.note}</span>}</span>
                  <div className="flex items-center gap-1">
                    <StatusBadge status={k.status} map={KOT_ST} />
                    <button className="btn-ghost btn-xs" title="Print KOT" onClick={async () => printKot(o, k, await loadAppSettings())}><Icon name="printer" size={14} /></button>
                  </div>
                </div>
                {its.map(i => (
                  <div key={i.id} className={`flex items-start gap-2 px-4 py-2 text-sm ${i.status !== 'active' ? 'opacity-50 line-through' : ''}`}>
                    {splitSel && i.status === 'active' && <input type="checkbox" className="mt-1" checked={splitSel.includes(i.id)} onChange={() => setSplitSel(s => s.includes(i.id) ? s.filter(x => x !== i.id) : [...s, i.id])} />}
                    <VegMark type={i.food_type} />
                    <div className="flex-1"><p className="font-medium">{+i.qty} × {i.name}{i.variant_name && <span className="text-ink-500"> ({i.variant_name})</span>}</p>
                      {i.addons?.length > 0 && <p className="text-xs text-ink-500">+ {i.addons.map(a => a.name).join(', ')}</p>}
                      {i.note && <p className="text-xs text-amber-700">» {i.note}</p>}
                      {i.cancel_reason && <p className="text-xs text-red-600 no-underline">Cancelled: {i.cancel_reason}</p>}</div>
                    <span className="tabular-nums">{money(i.line_total)}</span>
                    {open && i.status === 'active' && !splitSel && <button className="text-ink-300 hover:text-red-600" title="Cancel item" onClick={() => cancelItem(i)}><Icon name="x" size={15} /></button>}
                  </div>
                ))}
              </div>
            )
          })}
          {splitSel && (
            <div className="rounded-xl bg-ink-900 text-white p-3 flex items-center gap-3">
              <p className="flex-1 text-sm">Tick the items for the separate bill ({splitSel.length} selected)</p>
              <button className="btn-ghost btn-sm text-white hover:bg-white/10" onClick={() => setSplitSel(null)}>Cancel</button>
              <button className="btn-primary btn-sm" disabled={!splitSel.length} onClick={() => run(() => api.post(`/orders/${o.id}/split`, { item_ids: splitSel }), () => setSplitSel(null))}>Create separate bill</button>
            </div>
          )}
          <div className="flex justify-between items-center px-1"><span className="text-sm text-ink-500">Subtotal (before tax)</span><span className="text-xl font-extrabold">{money(o.subtotal)}</span></div>
          {open && <div className="flex gap-2">
            {['ready', 'served'].map(s => <button key={s} className="btn-secondary btn-sm flex-1" onClick={() => run(() => api.post(`/orders/${o.id}/status`, { status: s }))}>Mark all {s}</button>)}
          </div>}
          {o.bill && <div className="rounded-xl bg-ink-50 p-3 text-sm flex justify-between"><span>Bill {o.bill.bill_no} · {titleCase(o.bill.payment_status)}</span><b>{money(o.bill.grand_total)}</b></div>}
          {o.cancel_reason && <p className="text-sm text-red-600">Cancelled: {o.cancel_reason}</p>}
        </div>
      )}
      <SettleModal order={settle} open={!!settle} onClose={() => setSettle(null)} onDone={() => { setSettle(null); onChanged?.(); onClose() }} />
    </Modal>
  )
}

function Board({ onOpen }) {
  const { data, loading, reload } = useFetch('/orders/board', null, { interval: 10000 })
  const [type, setType] = useState('all')
  const list = (data || []).filter(o => type === 'all' || o.order_type === type)
  const cols = [
    { k: 'pending', label: 'QR — to accept', match: o => o.pending_kots > 0 },
    { k: 'new', label: 'New', match: o => o.status === 'new' && !o.pending_kots },
    { k: 'preparing', label: 'Preparing', match: o => o.status === 'preparing' && !o.pending_kots },
    { k: 'ready', label: 'Ready to serve', match: o => o.status === 'ready' && !o.pending_kots },
    { k: 'served', label: 'Served · awaiting bill', match: o => o.status === 'served' && !o.pending_kots },
  ]
  if (loading && !data) return <Loading />
  return (
    <div>
      <div className="flex gap-1.5 mb-4">
        {[['all', 'All'], ['dine_in', 'Dine-in'], ['takeaway', 'Takeaway'], ['delivery', 'Delivery']].map(([k, l]) => (
          <button key={k} className={`chip ${type === k ? 'chip-active' : ''}`} onClick={() => setType(k)}>{l} {k !== 'all' && <span className="ml-1 opacity-60">{(data || []).filter(o => o.order_type === k).length}</span>}</button>
        ))}
        <div className="flex-1" /><button className="btn-ghost btn-sm" onClick={reload}><Icon name="refresh" size={14} />Refresh</button>
      </div>
      <div className="grid md:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
        {cols.map(c => {
          const os = list.filter(c.match)
          return (
            <div key={c.k} className="rounded-xl bg-ink-100/70 p-2.5 min-h-[200px]">
              <div className="flex items-center justify-between px-1.5 pb-2"><span className="text-xs font-bold uppercase tracking-wider text-ink-600">{c.label}</span><span className="text-xs font-bold text-ink-500">{os.length}</span></div>
              <div className="space-y-2">
                {os.map(o => {
                  const m = minutesSince(o.created_at)
                  return (
                    <button key={o.id} onClick={() => onOpen(o.id)} className={`w-full text-left bg-white rounded-lg shadow-card p-3 hover:shadow-pop transition ${c.k === 'pending' ? 'ring-2 ring-amber-400' : ''}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-ink-900">{o.table_name ? `Table ${o.table_name}` : TYPE[o.order_type]}</span>
                        <span className={`text-xs font-bold ${m > 30 ? 'text-red-600' : 'text-ink-500'}`}>{m}m</span>
                      </div>
                      <p className="text-[11px] text-ink-500 mt-0.5">{o.order_no}{o.customer_name && ` · ${o.customer_name}`}</p>
                      <div className="mt-2 text-xs text-ink-700 space-y-0.5">
                        {o.items.slice(0, 4).map((i, k) => <p key={k} className="truncate">{+i.qty}× {i.name}{i.variant_name && ` (${i.variant_name})`}</p>)}
                        {o.items.length > 4 && <p className="text-ink-400">+{o.items.length - 4} more</p>}
                      </div>
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-ink-100">
                        <span className="text-[11px] text-ink-500">{o.waiter_name || (o.source === 'qr' ? 'QR menu' : '')}</span>
                        <b className="text-sm">{money(o.subtotal).replace('.00', '')}</b>
                      </div>
                    </button>
                  )
                })}
                {!os.length && <p className="text-center text-xs text-ink-400 py-6">Nothing here</p>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function History({ onOpen }) {
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [status, setStatus] = useState('all')
  const [range, setRange] = useState({ from: today(), to: today() })
  const [page, setPage] = useState(1)
  const { data, meta, loading } = useFetch('/orders', { status, q: dq, page, ...range })
  return (
    <div className="card">
      <div className="flex flex-wrap gap-2 p-3 border-b border-ink-100">
        <SearchBox value={q} onChange={v => { setQ(v); setPage(1) }} className="w-full sm:w-56" placeholder="Order no, guest, table" />
        <select className="input w-auto" value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
          <option value="all">All statuses</option>{Object.entries(ORDER_ST).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <DateRange from={range.from} to={range.to} onChange={r => { setRange(r); setPage(1) }} />
      </div>
      <DataTable loading={loading} rows={data || []} onRowClick={o => onOpen(o.id)} columns={[
        { key: 'order_no', label: 'Order', render: o => <div><p className="font-semibold">{o.order_no}</p><p className="text-xs text-ink-500">{dateTime(o.created_at)}</p></div> },
        { key: 'type', label: 'Type', render: o => <span>{TYPE[o.order_type]}{o.table_name && <b> · {o.table_name}</b>}{o.source === 'qr' && <Badge tone="amber" className="ml-1">QR</Badge>}</span> },
        { key: 'customer_name', label: 'Guest', render: o => o.customer_name || '—' },
        { key: 'item_count', label: 'Items' },
        { key: 'waiter_name', label: 'Waiter', render: o => o.waiter_name || '—' },
        { key: 'status', label: 'Status', render: o => <StatusBadge status={o.status} map={ORDER_ST} /> },
        { key: 'total', label: 'Amount', align: 'right', render: o => <b>{money(o.grand_total ?? o.subtotal)}</b> },
      ]} empty={<EmptyState compact icon="orders" title="No orders in this period" />} />
      <Pagination meta={meta} onPage={setPage} />
    </div>
  )
}

export default function Orders() {
  const [tab, setTab] = useState('live')
  const [openId, setOpenId] = useState(null)
  const [key, setKey] = useState(0)
  return (
    <div>
      <PageHeader title="Orders" subtitle="Live order board and order history. Click an order for details, KOTs and actions." />
      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ key: 'live', label: 'Live board', icon: 'layers' }, { key: 'history', label: 'Order history', icon: 'history' }]} />
      {tab === 'live' ? <Board key={key} onOpen={setOpenId} /> : <History key={key} onOpen={setOpenId} />}
      <OrderDrawer id={openId} onClose={() => setOpenId(null)} onChanged={() => setKey(k => k + 1)} />
    </div>
  )
}
