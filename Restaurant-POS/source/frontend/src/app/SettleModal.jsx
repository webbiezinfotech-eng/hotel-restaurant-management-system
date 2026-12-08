import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useAuth } from '../core/auth'
import { useBrand } from '../core/brand'
import { loadAppSettings } from '../core/hooks'
import { money } from '../core/format'
import { Modal, Icon, Segmented, KeyVal, Field, Spinner } from '../ui'
import { printBill } from './printing'

const MODES = [['cash', 'Cash', 'cash'], ['upi', 'UPI', 'upi'], ['card', 'Card', 'card'], ['wallet', 'Wallet', 'wallet']]

/**
 * Bill & payment for an order. Supports discount, coupon, loyalty redemption,
 * split payments (any mix of modes), split equally helper, cash change, and balance due.
 */
export default function SettleModal({ order, open, onClose, onDone }) {
  const { can } = useAuth()
  const brand = useBrand()
  const [opts, setOpts] = useState({ discount_type: 'percent', discount_value: '', coupon_code: '', packaging_charge: undefined, delivery_charge: undefined })
  const [coupon, setCoupon] = useState('')
  const [cust, setCust] = useState({ name: '', phone: '' })
  const [pv, setPv] = useState(null)
  const [loading, setLoading] = useState(false)
  const [pays, setPays] = useState([{ mode: 'cash', amount: '' }])
  const [redeem, setRedeem] = useState(0)
  const [allowDue, setAllowDue] = useState(false)
  const [people, setPeople] = useState(2)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)

  useEffect(() => {
    if (!open || !order) return
    setOpts({ discount_type: 'percent', discount_value: '', coupon_code: '', packaging_charge: undefined, delivery_charge: undefined })
    setCoupon(''); setRedeem(0); setAllowDue(false); setDone(null)
    setCust({ name: order.customer_name || '', phone: order.customer_phone || '' })
    setPays([{ mode: 'cash', amount: '' }])
  }, [open, order?.id]) // eslint-disable-line

  const body = useMemo(() => {
    const b = { coupon_code: opts.coupon_code || undefined }
    if (+opts.discount_value > 0) { b.discount_type = opts.discount_type; b.discount_value = +opts.discount_value }
    if (opts.packaging_charge !== undefined && opts.packaging_charge !== '') b.packaging_charge = +opts.packaging_charge
    if (opts.delivery_charge !== undefined && opts.delivery_charge !== '') b.delivery_charge = +opts.delivery_charge
    return b
  }, [opts])

  useEffect(() => {
    if (!open || !order) return
    let live = true
    setLoading(true)
    const t = setTimeout(() => {
      api.post(`/orders/${order.id}/bill-preview`, body).then(r => { if (live) setPv(r.data.data) })
        .catch(e => { if (live) { toast.error(errMsg(e)); if (opts.coupon_code) setOpts(o => ({ ...o, coupon_code: '' })) } })
        .finally(() => live && setLoading(false))
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [open, order?.id, body]) // eslint-disable-line

  const pointValue = pv?.point_value || 1
  const redeemAmt = Math.min(pv?.grand_total || 0, redeem * pointValue)
  const payable = Math.max(0, (pv?.grand_total || 0) - redeemAmt)
  const paid = pays.reduce((a, p) => a + (+p.amount || 0), 0)
  const cashIn = pays.filter(p => p.mode === 'cash').reduce((a, p) => a + (+p.amount || 0), 0)
  const change = paid > payable ? paid - payable : 0
  const short = payable - paid

  const setPay = (i, patch) => setPays(ps => ps.map((p, k) => (k === i ? { ...p, ...patch } : p)))
  const fillExact = () => setPays(ps => ps.length === 1 ? [{ ...ps[0], amount: payable }] : ps.map((p, i) => (i === ps.length - 1 ? { ...p, amount: Math.max(0, payable - ps.slice(0, -1).reduce((a, x) => a + (+x.amount || 0), 0)).toFixed(2) } : p)))
  const splitEqually = () => {
    const n = Math.max(2, +people || 2)
    const each = Math.floor((payable / n) * 100) / 100
    setPays(Array.from({ length: n }, (_, i) => ({ mode: i === 0 ? 'cash' : 'upi', amount: i === n - 1 ? (payable - each * (n - 1)).toFixed(2) : each.toFixed(2) })))
  }

  const settle = async () => {
    if (short > 0.009 && !allowDue) { toast.error(`Short by ${money(short)}. Collect full payment or allow balance due.`); return }
    setBusy(true)
    try {
      const r = await api.post(`/orders/${order.id}/settle`, {
        ...body, customer_name: cust.name, customer_phone: cust.phone, redeem_points: redeem || 0,
        payments: pays.filter(p => +p.amount > 0).map(p => ({ mode: p.mode, amount: +p.amount, reference: p.reference })), allow_due: allowDue,
      })
      const bill = r.data.data
      toast.success(`Bill ${bill.bill_no} saved`)
      setDone(bill)
      const s = await loadAppSettings()
      if (s.auto_print_bill === '1') printBill(bill, s, brand)
    } catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }

  const finish = () => { const b = done; setDone(null); onDone?.(b) }

  if (!order) return null
  return (
    <Modal open={open} onClose={done ? finish : onClose} size="lg" title={done ? 'Payment complete' : `Bill & payment · ${order.table_name ? 'Table ' + order.table_name : order.order_no}`}
      footer={done ? <>
        <button className="btn-secondary" onClick={async () => printBill(done, await loadAppSettings(), brand)}><Icon name="printer" size={16} />Print bill</button>
        <button className="btn-primary" onClick={finish}>Done</button>
      </> : <>
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        <button className="btn-success btn-lg" disabled={busy || loading || !pv} onClick={settle}>{busy ? 'Saving…' : <>Settle {money(payable)}</>}</button>
      </>}>
      {done ? (
        <div className="text-center py-6">
          <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto"><Icon name="check" size={28} /></div>
          <p className="text-2xl font-extrabold mt-4">{money(done.grand_total)}</p>
          <p className="text-sm text-ink-500 mt-1">Bill {done.bill_no} · {done.payment_status === 'paid' ? 'Paid in full' : `Balance due ${money(done.due_amount)}`}</p>
          {change > 0 && <p className="mt-4 inline-block px-4 py-2 rounded-lg bg-amber-50 text-amber-800 font-bold">Return change: {money(change)}</p>}
          {+done.points_earned > 0 && <p className="text-xs text-ink-500 mt-3">Customer earned {done.points_earned} loyalty points</p>}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Customer phone"><input className="input" value={cust.phone} onChange={e => setCust({ ...cust, phone: e.target.value })} placeholder="For loyalty & e-bill" /></Field>
              <Field label="Customer name"><input className="input" value={cust.name} onChange={e => setCust({ ...cust, name: e.target.value })} /></Field>
            </div>
            {can('discount') && (
              <div className="rounded-xl border border-ink-200 p-3 space-y-3">
                <div className="flex items-center justify-between"><span className="text-xs font-bold text-ink-600">Discount</span>
                  <Segmented size="sm" value={opts.discount_type} onChange={v => setOpts({ ...opts, discount_type: v })} options={[{ value: 'percent', label: '%' }, { value: 'flat', label: '₹' }]} /></div>
                <div className="flex gap-2">
                  <input type="number" className="input" placeholder={opts.discount_type === 'percent' ? 'e.g. 10' : 'Amount'} value={opts.discount_value} onChange={e => setOpts({ ...opts, discount_value: e.target.value })} />
                  {[5, 10, 15].map(v => <button key={v} className="btn-secondary btn-sm" onClick={() => setOpts({ ...opts, discount_type: 'percent', discount_value: v })}>{v}%</button>)}
                </div>
                <div className="flex gap-2">
                  <input className="input uppercase" placeholder="Coupon code" value={coupon} onChange={e => setCoupon(e.target.value.toUpperCase())} />
                  {opts.coupon_code ? <button className="btn-ghost btn-sm text-red-600" onClick={() => { setOpts({ ...opts, coupon_code: '' }); setCoupon('') }}>Remove</button>
                    : <button className="btn-secondary btn-sm" disabled={!coupon} onClick={() => setOpts({ ...opts, coupon_code: coupon })}>Apply</button>}
                </div>
              </div>
            )}
            {order.order_type !== 'dine_in' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Packaging (₹)"><input type="number" className="input" value={opts.packaging_charge ?? pv?.packaging_charge ?? ''} onChange={e => setOpts({ ...opts, packaging_charge: e.target.value })} /></Field>
                {order.order_type === 'delivery' && <Field label="Delivery (₹)"><input type="number" className="input" value={opts.delivery_charge ?? pv?.delivery_charge ?? ''} onChange={e => setOpts({ ...opts, delivery_charge: e.target.value })} /></Field>}
              </div>
            )}
            {pv?.loyalty_enabled && pv.customer_points > 0 && (
              <div className="rounded-xl bg-violet-50 p-3 text-sm">
                <div className="flex items-center justify-between"><span className="font-semibold text-violet-900"><Icon name="gift" size={14} className="inline -mt-0.5 mr-1" />{pv.customer_points} points available</span>
                  <span className="text-xs text-violet-700">1 pt = {money(pointValue)}</span></div>
                {pv.customer_points >= pv.min_redeem ? (
                  <div className="flex items-center gap-2 mt-2">
                    <input type="number" className="input input-sm w-24" value={redeem || ''} max={pv.customer_points} onChange={e => setRedeem(Math.min(pv.customer_points, Math.max(0, +e.target.value)))} placeholder="Points" />
                    <button className="btn-secondary btn-xs" onClick={() => setRedeem(Math.min(pv.customer_points, Math.ceil((pv.grand_total || 0) / pointValue)))}>Use max</button>
                    {redeem > 0 && <span className="text-xs font-bold text-violet-800">−{money(redeemAmt)}</span>}
                  </div>
                ) : <p className="text-xs text-violet-700 mt-1">Minimum {pv.min_redeem} points needed to redeem.</p>}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-xl bg-ink-50 p-4 relative">
              {loading && <Spinner className="absolute top-3 right-3" size={14} />}
              {pv && <>
                <KeyVal k="Subtotal" v={money(pv.subtotal)} />
                {pv.discount_amount > 0 && <KeyVal k={`Discount${pv.coupon_code ? ` (${pv.coupon_code})` : ''}`} v={<span className="text-emerald-700">−{money(pv.discount_amount)}</span>} />}
                {pv.service_charge > 0 && <KeyVal k="Service charge" v={money(pv.service_charge)} />}
                {pv.packaging_charge > 0 && <KeyVal k="Packaging" v={money(pv.packaging_charge)} />}
                {pv.delivery_charge > 0 && <KeyVal k="Delivery" v={money(pv.delivery_charge)} />}
                {pv.tax_total > 0 && <KeyVal k={`GST ${pv.tax_rate}% (CGST + SGST)`} v={money(pv.tax_total)} />}
                {Math.abs(pv.round_off) > 0 && <KeyVal k="Round off" v={money(pv.round_off)} />}
                <div className="divider my-2" />
                <KeyVal k="Bill total" v={money(pv.grand_total)} strong />
                {redeemAmt > 0 && <KeyVal k="Loyalty redeemed" v={<span className="text-violet-700">−{money(redeemAmt)}</span>} />}
                <div className="flex items-end justify-between mt-2"><span className="text-sm font-bold text-ink-700">To pay</span><span className="text-3xl font-extrabold tracking-tight">{money(payable)}</span></div>
              </>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="label !mb-0">Payment</span>
                <div className="flex items-center gap-1.5">
                  <input type="number" min="2" className="input input-sm w-14" value={people} onChange={e => setPeople(e.target.value)} title="People" />
                  <button className="btn-ghost btn-xs" onClick={splitEqually}><Icon name="split" size={13} />Split equally</button>
                </div>
              </div>
              <div className="space-y-2">
                {pays.map((p, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="flex gap-1">
                      {MODES.map(([k, l]) => <button key={k} onClick={() => setPay(i, { mode: k })} className={`h-9 px-2.5 rounded-lg text-xs font-bold border ${p.mode === k ? 'bg-ink-900 text-white border-ink-900' : 'border-ink-200 text-ink-600 hover:bg-ink-50'}`}>{l}</button>)}
                    </div>
                    <input type="number" className="input text-right font-bold" value={p.amount} placeholder="0.00" onChange={e => setPay(i, { amount: e.target.value })} />
                    {pays.length > 1 && <button className="btn-ghost btn-icon h-9 w-9 text-ink-400" onClick={() => setPays(ps => ps.filter((_, k) => k !== i))}><Icon name="x" size={15} /></button>}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 mt-2">
                <button className="btn-secondary btn-xs" onClick={fillExact}>Exact amount</button>
                <button className="btn-secondary btn-xs" onClick={() => setPays(ps => [...ps, { mode: 'upi', amount: Math.max(0, short).toFixed(2) }])}><Icon name="plus" size={12} />Add payment mode</button>
                {[500, 1000, 2000].filter(v => v >= payable).slice(0, 2).map(v => <button key={v} className="btn-secondary btn-xs" onClick={() => setPays([{ mode: 'cash', amount: v }])}>Cash {money(v).replace('.00', '')}</button>)}
              </div>
              <div className="mt-3 text-sm">
                {change > 0 && cashIn > 0 && <p className="font-bold text-amber-700">Return change: {money(change)}</p>}
                {short > 0.009 && <p className="font-semibold text-red-600">Remaining: {money(short)}</p>}
                {short > 0.009 && (
                  <label className="flex items-center gap-2 mt-2 text-xs text-ink-600"><input type="checkbox" checked={allowDue} onChange={e => setAllowDue(e.target.checked)} />Keep {money(short)} as balance due (customer phone required)</label>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
