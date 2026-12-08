import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import api, { errMsg, fileUrl } from '../core/api'
import { useFetch, useDebounce, useHotkey, loadAppSettings } from '../core/hooks'
import { useAuth } from '../core/auth'
import { money } from '../core/format'
import { Icon, Modal, Segmented, VegMark, Loading, EmptyState, Badge, confirm } from '../ui'
import SettleModal from '../app/SettleModal'
import { printKot } from '../app/printing'

let lineSeq = 1

function OptionsModal({ item, onClose, onAdd }) {
  const [variant, setVariant] = useState(null)
  const [addons, setAddons] = useState([])
  const [qty, setQty] = useState(1)
  const [note, setNote] = useState('')
  useEffect(() => { if (item) { setVariant(item.variants[0] || null); setAddons([]); setQty(1); setNote('') } }, [item])
  if (!item) return null
  const price = (variant ? +variant.price : +item.price) + addons.reduce((a, x) => a + +x.price, 0)
  return (
    <Modal open onClose={onClose} size="sm" title={item.name}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={() => onAdd({ item, variant, addons, qty, note })}>Add · {money(price * qty)}</button></>}>
      {item.variants.length > 0 && (
        <div className="mb-4">
          <p className="label">Size / variant</p>
          <div className="grid grid-cols-2 gap-2">
            {item.variants.map(v => (
              <button key={v.id} onClick={() => setVariant(v)} className={`flex justify-between items-center px-3 h-11 rounded-lg border text-sm font-semibold ${variant?.id === v.id ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-ink-200 hover:bg-ink-50'}`}>
                {v.name}<span>{money(v.price)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {item.addons.length > 0 && (
        <div className="mb-4">
          <p className="label">Add-ons</p>
          <div className="space-y-1.5">
            {item.addons.map(a => {
              const on = addons.some(x => x.id === a.id)
              return (
                <label key={a.id} className={`flex items-center justify-between px-3 h-10 rounded-lg border text-sm cursor-pointer ${on ? 'border-brand-600 bg-brand-50' : 'border-ink-200'}`}>
                  <span className="flex items-center gap-2"><input type="checkbox" checked={on} onChange={() => setAddons(on ? addons.filter(x => x.id !== a.id) : [...addons, a])} />{a.name}</span>
                  <span className="text-ink-600">+{money(a.price)}</span>
                </label>
              )
            })}
          </div>
        </div>
      )}
      <div className="flex items-center gap-3">
        <div className="flex items-center border border-ink-200 rounded-lg">
          <button className="w-9 h-9 text-lg" onClick={() => setQty(q => Math.max(1, q - 1))}>−</button>
          <span className="w-8 text-center font-bold">{qty}</span>
          <button className="w-9 h-9 text-lg" onClick={() => setQty(q => q + 1)}>+</button>
        </div>
        <input className="input" placeholder="Note for kitchen (optional)" value={note} onChange={e => setNote(e.target.value)} />
      </div>
    </Modal>
  )
}

export default function POS() {
  const { can, user } = useAuth()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data: menu, loading } = useFetch('/pos/menu')
  const { data: floor, reload: reloadFloor } = useFetch('/floor')
  const { data: waiters } = useFetch('/staff/lookup', { role: 'waiter,manager,cashier,admin' })

  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')
  const dq = useDebounce(q, 150)
  const [veg, setVeg] = useState('all')
  const [type, setType] = useState('dine_in')
  const [tableId, setTableId] = useState('')
  const [guests, setGuests] = useState(2)
  const [waiterId, setWaiterId] = useState('')
  const [cust, setCust] = useState({ phone: '', name: '', address: '' })
  const [found, setFound] = useState(null)
  const [cart, setCart] = useState([])
  const [order, setOrder] = useState(null)
  const [picking, setPicking] = useState(null)
  const [busy, setBusy] = useState(false)
  const [settle, setSettle] = useState(null)
  const [kotNote, setKotNote] = useState('')
  const searchRef = useRef(null)

  // Load existing order (from ?order= or occupied table)
  const loadOrder = async id => {
    try {
      const r = await api.get(`/orders/${id}`)
      const o = r.data.data
      if (!['pending', 'new', 'preparing', 'ready', 'served'].includes(o.status)) { setOrder(null); return }
      setOrder(o); setType(o.order_type); setTableId(o.table_id ? String(o.table_id) : ''); setGuests(o.guests)
      setCust({ phone: o.customer_phone || '', name: o.customer_name || '', address: o.delivery_address || '' })
      setWaiterId(o.waiter_id ? String(o.waiter_id) : '')
    } catch (e) { toast.error(errMsg(e)) }
  }
  useEffect(() => {
    const oid = params.get('order'), tid = params.get('table')
    if (oid) loadOrder(oid)
    else if (tid) { setType('dine_in'); setTableId(tid) }
  }, []) // eslint-disable-line

  useEffect(() => {
    if (!floor || type !== 'dine_in' || !tableId) return
    const t = floor.tables.find(x => String(x.id) === String(tableId))
    if (t?.order && t.order.id !== order?.id) loadOrder(t.order.id)
    else if (!t?.order && order && order.table_id && String(order.table_id) === String(tableId)) setOrder(null)
    if (t && !t.order && !order) setGuests(Math.min(t.capacity, 2))
  }, [tableId, floor]) // eslint-disable-line

  // Customer lookup
  const dphone = useDebounce(cust.phone, 400)
  useEffect(() => {
    if (!dphone || dphone.replace(/\D/g, '').length < 10) { setFound(null); return }
    api.get('/customers/lookup', { params: { phone: dphone } }).then(r => {
      setFound(r.data.data)
      if (r.data.data && !cust.name) setCust(c => ({ ...c, name: r.data.data.name }))
    }).catch(() => {})
  }, [dphone]) // eslint-disable-line

  const items = useMemo(() => {
    let list = menu?.items || []
    if (cat !== 'all') list = list.filter(i => String(i.category_id) === String(cat))
    if (veg !== 'all') list = list.filter(i => (veg === 'veg' ? i.food_type === 'veg' : i.food_type !== 'veg'))
    if (dq) { const s = dq.toLowerCase(); list = (menu?.items || []).filter(i => i.name.toLowerCase().includes(s) || (i.short_code || '').toLowerCase() === s) }
    return list
  }, [menu, cat, veg, dq])

  const addLine = ({ item, variant, addons = [], qty = 1, note = '' }) => {
    const unit = (variant ? +variant.price : +item.price) + addons.reduce((a, x) => a + +x.price, 0)
    setCart(c => {
      const same = c.find(l => l.item.id === item.id && (l.variant?.id || null) === (variant?.id || null) && !addons.length && !l.addons.length && !note && !l.note)
      if (same) return c.map(l => (l === same ? { ...l, qty: l.qty + qty } : l))
      return [...c, { key: lineSeq++, item, variant, addons, qty, note, unit }]
    })
    setPicking(null)
  }
  const tap = item => {
    if (!item.is_available) { toast.error(`${item.name} is out of stock`); return }
    if (item.variants.length || item.addons.length) setPicking(item)
    else addLine({ item })
  }
  const setQty = (key, qty) => setCart(c => (qty <= 0 ? c.filter(l => l.key !== key) : c.map(l => (l.key === key ? { ...l, qty } : l))))
  const setNote = (key, note) => setCart(c => c.map(l => (l.key === key ? { ...l, note } : l)))

  const cartTotal = cart.reduce((a, l) => a + l.unit * l.qty, 0)
  const existingTotal = order ? +order.subtotal : 0
  const tables = floor?.tables || []
  const selectedTable = tables.find(t => String(t.id) === String(tableId))

  const reset = () => {
    setCart([]); setOrder(null); setKotNote(''); setCust({ phone: '', name: '', address: '' }); setFound(null)
    if (type === 'dine_in') setTableId('')
    setParams({}); reloadFloor()
  }

  const payloadLines = () => cart.map(l => ({ item_id: l.item.id, variant_id: l.variant?.id, addon_ids: l.addons.map(a => a.id), qty: l.qty, note: l.note }))

  /** Send cart to kitchen. Returns the up-to-date order. */
  const sendKot = async ({ print = false, silent = false } = {}) => {
    if (!cart.length) { if (!order) toast.error('Add items first'); return order }
    if (type === 'dine_in' && !tableId) { toast.error('Select a table'); return null }
    if (type === 'delivery' && !cust.address.trim()) { toast.error('Enter the delivery address'); return null }
    setBusy(true)
    try {
      let o
      if (order) {
        const r = await api.post(`/orders/${order.id}/items`, { items: payloadLines(), kot_note: kotNote })
        o = r.data.data
      } else {
        const r = await api.post('/orders', {
          order_type: type, table_id: type === 'dine_in' ? tableId : null, guests, waiter_id: waiterId || undefined,
          customer_name: cust.name, customer_phone: cust.phone, delivery_address: cust.address, items: payloadLines(), kot_note: kotNote,
        })
        o = r.data.data
      }
      if (!silent) toast.success(`KOT #${o.kots.find(k => k.id === o.last_kot_id)?.kot_no || ''} sent to kitchen`)
      const s = await loadAppSettings()
      if (print || s.auto_print_kot === '1') printKot(o, o.kots.find(k => k.id === o.last_kot_id), s)
      setCart([]); setKotNote(''); setOrder(o); reloadFloor()
      return o
    } catch (e) { toast.error(errMsg(e)); return null } finally { setBusy(false) }
  }

  const openBill = async () => {
    if (!can('billing')) { toast.error('Your login cannot take payments. Send KOT and ask the cashier to bill.'); return }
    let o = order
    if (cart.length) o = await sendKot({ silent: true })
    if (!o) { if (!cart.length) toast.error('Add items first'); return }
    setSettle(o)
  }

  const cancelOrder = async () => {
    const reason = await confirm({ title: 'Cancel this order?', message: 'All items will be cancelled and the table will be freed.', input: true, required: true, label: 'Reason', danger: true, confirmText: 'Cancel order' })
    if (!reason) return
    try { await api.post(`/orders/${order.id}/cancel`, { reason }); toast.success('Order cancelled'); reset() } catch (e) { toast.error(errMsg(e)) }
  }

  useHotkey('F2', () => searchRef.current?.focus())
  useHotkey('F4', () => sendKot())
  useHotkey('F8', () => openBill())

  if (loading && !menu) return <Loading />

  const tablesByArea = tables.reduce((a, t) => { (a[t.area] = a[t.area] || []).push(t); return a }, {})

  return (
    <div className="-mx-4 sm:-mx-6 -my-5 sm:-my-6 h-[calc(100vh-64px)] flex flex-col lg:flex-row bg-ink-50">
      {/* ---------- Menu ---------- */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="px-4 pt-4 pb-3 space-y-3 bg-white border-b border-ink-200">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input ref={searchRef} className="input h-10 pl-9" placeholder="Search dish or short code…  (F2)" value={q} onChange={e => setQ(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && items[0]) { tap(items[0]); setQ('') } }} />
            </div>
            <Segmented value={veg} onChange={setVeg} options={[{ value: 'all', label: 'All' }, { value: 'veg', label: 'Veg' }, { value: 'nonveg', label: 'Non-veg' }]} />
          </div>
          <div className="flex gap-1.5 overflow-x-auto scrollbar-none -mx-1 px-1">
            <button onClick={() => setCat('all')} className={`chip shrink-0 ${cat === 'all' ? 'chip-active' : ''}`}>All items</button>
            {menu?.categories.map(c => <button key={c.id} onClick={() => setCat(String(c.id))} className={`chip shrink-0 ${String(cat) === String(c.id) ? 'chip-active' : ''}`}>{c.name}</button>)}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {!items.length ? <EmptyState icon="search" title="No dishes match" /> : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
              {items.map(i => (
                <button key={i.id} onClick={() => tap(i)} className={`group text-left bg-white rounded-xl shadow-card hover:shadow-pop transition p-3 flex flex-col min-h-[104px] relative ${!i.is_available ? 'opacity-50' : ''}`}>
                  {i.image && <img src={fileUrl(i.image)} alt="" className="w-full h-20 object-cover rounded-lg mb-2" />}
                  <div className="flex items-start gap-1.5"><VegMark type={i.food_type} /><span className="text-[13px] font-semibold text-ink-900 leading-snug line-clamp-2">{i.name}</span></div>
                  <div className="mt-auto pt-2 flex items-end justify-between">
                    <span className="text-sm font-extrabold text-ink-900">{money(i.variants[0]?.price ?? i.price).replace('.00', '')}{i.variants.length > 0 && <span className="text-[10px] text-ink-400 font-semibold"> +</span>}</span>
                    {!i.is_available ? <Badge tone="red">Sold out</Badge> : i.short_code && <span className="text-[10px] font-mono text-ink-400">{i.short_code}</span>}
                  </div>
                  {cart.some(l => l.item.id === i.id) && <span className="absolute top-2 right-2 min-w-5 h-5 px-1 rounded-full bg-brand-600 text-white text-[10px] font-bold flex items-center justify-center">{cart.filter(l => l.item.id === i.id).reduce((a, l) => a + l.qty, 0)}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ---------- Order panel ---------- */}
      <div className="w-full lg:w-[400px] shrink-0 bg-white border-l border-ink-200 flex flex-col max-h-[60vh] lg:max-h-none">
        <div className="p-4 space-y-3 border-b border-ink-100">
          <div className="flex items-center justify-between">
            <Segmented value={type} onChange={v => { if (order) return; setType(v) }} options={[{ value: 'dine_in', label: 'Dine-in' }, { value: 'takeaway', label: 'Takeaway' }, { value: 'delivery', label: 'Delivery' }]} />
            {(order || cart.length > 0) && <button className="btn-ghost btn-xs" onClick={reset}><Icon name="refresh" size={13} />New</button>}
          </div>
          {type === 'dine_in' && (
            <div className="flex gap-2">
              <select className="input flex-1" value={tableId} disabled={!!order} onChange={e => setTableId(e.target.value)}>
                <option value="">Select table…</option>
                {Object.entries(tablesByArea).map(([area, ts]) => (
                  <optgroup key={area} label={area}>
                    {ts.map(t => <option key={t.id} value={t.id}>{t.name} · {t.capacity} seats{t.order ? ' · running ' + money(t.order.subtotal) : t.status !== 'available' ? ` · ${t.status}` : ''}</option>)}
                  </optgroup>
                ))}
              </select>
              <input type="number" min="1" className="input w-20" value={guests} onChange={e => setGuests(+e.target.value)} title="Guests" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <input className="input" placeholder="Customer phone" value={cust.phone} onChange={e => setCust({ ...cust, phone: e.target.value })} />
            <input className="input" placeholder="Name" value={cust.name} onChange={e => setCust({ ...cust, name: e.target.value })} />
          </div>
          {found && <p className="text-xs text-ink-500 -mt-1"><Icon name="star" size={12} className="inline -mt-0.5 text-amber-500" /> Returning guest · {found.visits} visits · <b>{found.loyalty_points} pts</b>{found.preferences && <> · <i>{found.preferences}</i></>}</p>}
          {type === 'delivery' && <textarea className="input min-h-[56px]" rows={2} placeholder="Delivery address" value={cust.address} onChange={e => setCust({ ...cust, address: e.target.value })} />}
          {type === 'dine_in' && !order && (
            <select className="input input-sm" value={waiterId} onChange={e => setWaiterId(e.target.value)}>
              <option value="">Waiter: {user?.name}</option>
              {waiters?.filter(w => w.id !== user?.id).map(w => <option key={w.id} value={w.id}>Waiter: {w.name}</option>)}
            </select>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {order && (
            <div className="px-4 pt-3 pb-2 bg-ink-50/70 border-b border-ink-100">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold text-ink-500 uppercase tracking-wider">Running order {order.order_no}</p>
                <Badge tone="amber">{order.status}</Badge>
              </div>
              {order.items.filter(i => i.status === 'active').map(i => (
                <div key={i.id} className="flex justify-between text-[13px] py-1 text-ink-600">
                  <span className="truncate pr-2"><span className="font-semibold text-ink-800">{+i.qty}×</span> {i.name}{i.variant_name && ` (${i.variant_name})`}</span>
                  <span className="tabular-nums">{money(i.line_total)}</span>
                </div>
              ))}
            </div>
          )}
          {!cart.length && !order && <EmptyState icon="pos" title="No items yet" message="Tap dishes on the left to add them. Press Enter in search to add the first match." />}
          {cart.length > 0 && <div className="px-4 pt-3 pb-1 text-xs font-bold text-ink-500 uppercase tracking-wider">{order ? 'New items (next KOT)' : 'Items'}</div>}
          <div className="divide-y divide-ink-100">
            {cart.map(l => (
              <div key={l.key} className="px-4 py-2.5">
                <div className="flex items-start gap-2">
                  <VegMark type={l.item.food_type} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-ink-900 leading-tight">{l.item.name}{l.variant && <span className="text-ink-500 font-medium"> · {l.variant.name}</span>}</p>
                    {l.addons.length > 0 && <p className="text-[11px] text-ink-500">+ {l.addons.map(a => a.name).join(', ')}</p>}
                    <input className="text-[11px] text-ink-500 w-full bg-transparent outline-none placeholder:text-ink-300 mt-0.5" placeholder="+ add note" value={l.note} onChange={e => setNote(l.key, e.target.value)} />
                  </div>
                  <div className="flex items-center border border-ink-200 rounded-lg shrink-0">
                    <button className="w-7 h-7 text-ink-600" onClick={() => setQty(l.key, l.qty - 1)}>−</button>
                    <span className="w-6 text-center text-sm font-bold">{l.qty}</span>
                    <button className="w-7 h-7 text-ink-600" onClick={() => setQty(l.key, l.qty + 1)}>+</button>
                  </div>
                  <span className="w-16 text-right text-[13px] font-bold tabular-nums">{money(l.unit * l.qty)}</span>
                </div>
              </div>
            ))}
          </div>
          {cart.length > 0 && <div className="px-4 py-2"><input className="input input-sm" placeholder="Note for this KOT (optional)" value={kotNote} onChange={e => setKotNote(e.target.value)} /></div>}
        </div>

        <div className="border-t border-ink-200 p-4 space-y-3 bg-white">
          <div className="flex items-end justify-between">
            <div className="text-xs text-ink-500">
              {order && <p>Running: {money(existingTotal)}</p>}
              {cart.length > 0 && <p>New: {money(cartTotal)} · {cart.reduce((a, l) => a + l.qty, 0)} items</p>}
              <p className="text-[10px] mt-0.5">Taxes added at billing</p>
            </div>
            <div className="text-right"><p className="text-xs text-ink-500">Subtotal</p><p className="text-2xl font-extrabold tracking-tight">{money(existingTotal + cartTotal)}</p></div>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button className="btn-dark btn-lg" disabled={busy || !cart.length} onClick={() => sendKot()}><Icon name="send" size={16} />Send KOT <span className="kbd bg-white/10 border-white/20 text-white/70">F4</span></button>
            <button className="btn-secondary btn-lg px-3" disabled={busy || !cart.length} title="Send KOT & print" onClick={() => sendKot({ print: true })}><Icon name="printer" size={16} /></button>
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-2">
            {order && can(['orders', 'bill_cancel']) ? <button className="btn-danger-soft btn-lg px-3" onClick={cancelOrder} title="Cancel order"><Icon name="trash" size={16} /></button> : <span />}
            <button className="btn-primary btn-lg" disabled={busy || (!cart.length && !order)} onClick={openBill}><Icon name="receipt" size={16} />{type === 'dine_in' ? 'Bill & settle' : 'Pay & close'} <span className="kbd bg-white/15 border-white/20 text-white/80">F8</span></button>
          </div>
          {selectedTable?.reservation && !order && <p className="text-[11px] text-amber-700"><Icon name="calendar" size={12} className="inline -mt-0.5" /> Reserved for {selectedTable.reservation.name} at {new Date(selectedTable.reservation.reserved_for.replace(' ', 'T')).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</p>}
        </div>
      </div>

      <OptionsModal item={picking} onClose={() => setPicking(null)} onAdd={addLine} />
      <SettleModal order={settle} open={!!settle} onClose={() => setSettle(null)} onDone={() => { setSettle(null); reset(); if (params.get('from') === 'tables') nav('/tables') }} />
    </div>
  )
}
