import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useAppSettings } from '../core/hooks'
import { useAuth } from '../core/auth'
import { useBrand } from '../core/brand'
import { money, date, dateTime, titleCase, today, addDays, nightsBetween } from '../core/format'
import { Modal, Tabs, Badge, StatusBadge, Icon, Loading, KeyVal, Field, Dropdown, confirm, Avatar } from '../ui'
import { printInvoice, printConfirmation, printRegistrationCard } from './printing'
import { SOURCES, ID_TYPES } from './BookingForm'

export const BK_ST = { tentative: ['amber', 'Tentative'], confirmed: ['blue', 'Confirmed'], checked_in: ['green', 'In house'], checked_out: ['gray', 'Checked out'], cancelled: ['red', 'Cancelled'], no_show: ['red', 'No-show'] }
const SRC = Object.fromEntries(SOURCES.map(([k, l]) => [k, l.split(' (')[0]]))
const MODES = ['cash', 'upi', 'card', 'bank', 'other']

export default function BookingDrawer({ id, onClose, onChanged }) {
  const { can } = useAuth()
  const brand = useBrand()
  const settings = useAppSettings()
  const { data: b, loading, reload, setData } = useFetch(id ? `/bookings/${id}` : null)
  const { data: services } = useFetch(id ? '/services' : null)
  const [tab, setTab] = useState('bill')
  const [modal, setModal] = useState(null)
  const [f, setF] = useState({})
  const [rooms, setRooms] = useState([])
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (id) setTab('bill') }, [id])

  const run = async (fn, after) => {
    setBusy(true)
    try { const r = await fn(); toast.success(r.data.message); if (r.data.data?.folio) setData(r.data.data); else reload(); setModal(null); onChanged?.(); after?.(r.data.data) } catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }
  const loadRooms = async (from, to) => {
    try { const r = await api.get('/rooms/availability', { params: { from, to, exclude: b.id } }); setRooms(r.data.data) } catch (e) { toast.error(errMsg(e)) }
  }
  const open = async (m, init = {}) => {
    setF(init); setModal(m)
    if (m === 'checkin') loadRooms(b.check_in_date, b.check_out_date)
    if (m === 'room') loadRooms(b.status === 'checked_in' ? today() > b.check_in_date ? today() : b.check_in_date : b.check_in_date, b.check_out_date)
  }
  const wa = () => {
    const msg = b.status === 'checked_out'
      ? `Dear ${b.guest_name}, thank you for staying at ${brand.business_name}! Invoice ${b.invoice?.invoice_no}: ${money(b.folio.grand_total)}${b.folio.balance > 0 ? `, balance ${money(b.folio.balance)}` : ''}. We hope to host you again.`
      : `Dear ${b.guest_name}, your booking ${b.booking_no} at ${brand.business_name} is ${b.status === 'tentative' ? 'on hold' : 'confirmed'}.\nCheck-in: ${date(b.check_in_date)} (from ${settings.check_in_time || '12:00'})\nCheck-out: ${date(b.check_out_date)}\nRoom: ${b.room_type}${b.room_no ? ' ' + b.room_no : ''} · ${b.adults} adult(s)\nTotal (est.): ${money(b.folio.grand_total)} · Paid: ${money(b.folio.paid)}\n${brand.address || ''}`
    window.open(`https://wa.me/${String(b.guest_phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(msg)}`, '_blank')
  }

  if (!id) return null
  const fo = b?.folio
  const active = b && ['tentative', 'confirmed'].includes(b.status)
  const inHouse = b?.status === 'checked_in'
  const nightRate = b ? +b.rate_per_night : 0

  return (
    <Modal open={!!id} onClose={onClose} side size="lg" title={b ? `${b.booking_no}` : 'Booking'} subtitle={b ? `${SRC[b.source]}${b.source_ref ? ' · ' + b.source_ref : ''} · created ${dateTime(b.created_at)} by ${b.created_by_name || '—'}` : ''}
      footer={b && <>
        <Dropdown align="left" trigger={<button className="btn-ghost mr-auto"><Icon name="printer" size={15} />Print</button>} items={[
          { label: b.invoice ? 'Tax invoice' : 'Proforma bill', icon: 'receipt', onClick: () => printInvoice(b, settings, brand) },
          { label: 'Booking confirmation', icon: 'checkCircle', onClick: () => printConfirmation(b, settings, brand) },
          { label: 'Guest registration card (GRC)', icon: 'user', onClick: () => printRegistrationCard(b, settings, brand) },
          { label: 'Send on WhatsApp', icon: 'message', onClick: wa, hidden: !b.guest_phone },
        ]} />
        {active && <>
          <Dropdown trigger={<button className="btn-secondary">More<Icon name="chevronDown" size={14} /></button>} items={[
            { label: 'Modify booking', icon: 'edit', onClick: () => open('modify', { check_in_date: b.check_in_date, check_out_date: b.check_out_date, adults: b.adults, children: b.children, rate_per_night: b.rate_per_night, discount_amount: b.discount_amount, special_requests: b.special_requests || '', expected_arrival: b.expected_arrival || '' }) },
            { label: b.room_id ? 'Change room' : 'Assign room', icon: 'swap', onClick: () => open('room', { room_id: '' }) },
            { label: 'Take advance', icon: 'wallet', onClick: () => open('pay', { kind: 'advance', mode: 'upi', amount: '' }) },
            { divider: true },
            { label: 'Mark no-show', icon: 'ban', onClick: () => open('cancel', { type: 'no_show', reason: 'Guest did not arrive', charge: nightRate }) },
            { label: 'Cancel booking', icon: 'x', danger: true, onClick: () => open('cancel', { type: 'cancel', reason: '', charge: Math.round(nightRate * (+settings.cancellation_charge_pct || 0) / 100) }) },
          ]} />
          {can('frontdesk') && <button className="btn-primary" onClick={() => open('checkin', { room_id: b.room_id ? String(b.room_id) : '', id_type: b.id_type || 'Aadhaar', id_number: b.id_number || '', early_checkin_charge: '', vehicle_no: b.vehicle_no || '', arriving_from: b.arriving_from || '' })}><Icon name="key" size={15} />Check in</button>}
        </>}
        {inHouse && <>
          <Dropdown trigger={<button className="btn-secondary">More<Icon name="chevronDown" size={14} /></button>} items={[
            { label: 'Extend / shorten stay', icon: 'calendar', onClick: () => open('modify', { check_out_date: b.check_out_date }) },
            { label: 'Change room', icon: 'swap', onClick: () => open('room', { room_id: '', apply_new_rate: false }) },
          ]} />
          <button className="btn-secondary" onClick={() => open('charge', { service_id: '', qty: 1, rate: '', description: '' })}><Icon name="plus" size={15} />Charge</button>
          <button className="btn-secondary" onClick={() => open('pay', { kind: 'payment', mode: 'upi', amount: fo.balance > 0 ? fo.balance : '' })}><Icon name="wallet" size={15} />Payment</button>
          {can('frontdesk') && <button className="btn-primary" onClick={() => open('checkout', { late_checkout_charge: '', payment: { amount: fo.balance > 0 ? fo.balance : '', mode: 'upi' }, allow_balance: false })}><Icon name="logout" size={15} />Check out</button>}
        </>}
        {['checked_out', 'cancelled', 'no_show'].includes(b.status) && <>
          {fo.balance > 0.009 && <button className="btn-success" onClick={() => open('pay', { kind: 'payment', mode: 'upi', amount: fo.balance })}>Collect {money(fo.balance)}</button>}
          {fo.balance < -0.009 && can('refunds') && <button className="btn-danger-soft" onClick={() => open('pay', { kind: 'refund', mode: 'upi', amount: -fo.balance })}>Refund {money(-fo.balance)}</button>}
          {b.invoice && <button className="btn-primary" onClick={() => printInvoice(b, settings, brand)}><Icon name="printer" size={15} />Invoice</button>}
        </>}
      </>}>
      {loading && !b ? <Loading /> : b && (
        <div className="space-y-5">
          <div className="flex items-start gap-4">
            <Avatar name={b.guest_name} size={48} />
            <div className="flex-1 min-w-0">
              <p className="text-lg font-bold text-ink-900">{b.guest_name} {+b.is_vip ? <Badge tone="brand">VIP</Badge> : null} {+b.is_blacklisted ? <Badge tone="red">Flagged guest</Badge> : null}</p>
              <p className="text-sm text-ink-500">{b.guest_phone}{b.company && ` · ${b.company}`}{b.id_number && ` · ${b.id_type} ${b.id_number}`}</p>
            </div>
            <StatusBadge status={b.status} map={BK_ST} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="card p-3"><p className="text-[11px] text-ink-500">Room</p><p className="text-lg font-extrabold">{b.room_no || '—'}</p><p className="text-[11px] text-ink-500 truncate">{b.room_type}</p></div>
            <div className="card p-3"><p className="text-[11px] text-ink-500">Check-in</p><p className="font-bold">{date(b.check_in_date)}</p><p className="text-[11px] text-ink-500">{b.actual_check_in ? `arrived ${dateTime(b.actual_check_in).split(', ')[1]}` : b.expected_arrival ? `ETA ${b.expected_arrival}` : ''}</p></div>
            <div className="card p-3"><p className="text-[11px] text-ink-500">Check-out</p><p className="font-bold">{date(b.check_out_date)}</p><p className="text-[11px] text-ink-500">{fo.nights} night{fo.nights > 1 ? 's' : ''}</p></div>
            <div className="card p-3"><p className="text-[11px] text-ink-500">Guests</p><p className="font-bold">{b.adults} A{+b.children ? ` · ${b.children} C` : ''}</p><p className="text-[11px] text-ink-500">{b.meal_plan || 'EP'}</p></div>
          </div>
          {b.special_requests && <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-sm text-amber-900"><Icon name="info" size={14} className="inline -mt-0.5 mr-1" />{b.special_requests}</div>}
          {b.cancel_reason && <p className="text-sm text-red-600">{titleCase(b.status)}: {b.cancel_reason} · {dateTime(b.cancelled_at)}</p>}

          <Tabs value={tab} onChange={setTab} tabs={[{ key: 'bill', label: 'Room bill' }, { key: 'guests', label: `Guests (${b.companions.length + 1})` }, { key: 'info', label: 'Details' }]} />

          {tab === 'bill' && (
            <div className="space-y-4">
              <div className="card divide-y divide-ink-100">
                <div className="flex justify-between px-4 py-2.5 text-sm"><span>Room · {fo.nights} night × {money(b.rate_per_night)}</span><b>{money(fo.room_charges)}</b></div>
                {+fo.extra_person_charges > 0 && <div className="flex justify-between px-4 py-2.5 text-sm"><span>Extra persons ({b.extra_adults} adult{+b.extra_children ? `, ${b.extra_children} child` : ''})</span><b>{money(fo.extra_person_charges)}</b></div>}
                {+fo.discount > 0 && <div className="flex justify-between px-4 py-2.5 text-sm text-emerald-700"><span>Discount</span><b>−{money(fo.discount)}</b></div>}
                {b.charges.map(c => (
                  <div key={c.id} className={`flex items-center justify-between gap-2 px-4 py-2.5 text-sm ${+c.is_void ? 'opacity-45 line-through' : ''}`}>
                    <span className="min-w-0"><span className="text-ink-800">{c.description}</span>{+c.qty !== 1 && <span className="text-ink-500"> · {+c.qty} × {money(c.rate)}</span>}<span className="block text-[11px] text-ink-400 no-underline">{date(c.charge_date)} · {titleCase(c.category)} · GST {+c.tax_rate}%{c.void_reason && ` · removed: ${c.void_reason}`}</span></span>
                    <span className="flex items-center gap-2 shrink-0"><b>{money(c.amount)}</b>
                      {!+c.is_void && b.status !== 'checked_out' && can(['billing', 'refunds']) && <button className="text-ink-300 hover:text-red-600" title="Remove charge" onClick={async () => { const reason = await confirm({ title: 'Remove this charge?', input: true, required: true, label: 'Reason', danger: true, confirmText: 'Remove' }); if (reason) run(() => api.post(`/bookings/${b.id}/charges/${c.id}/void`, { reason })) }}><Icon name="x" size={14} /></button>}
                    </span>
                  </div>
                ))}
                {+fo.cancellation_charge > 0 && <div className="flex justify-between px-4 py-2.5 text-sm"><span>Cancellation / no-show charge</span><b>{money(fo.cancellation_charge)}</b></div>}
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="px-1">
                  <KeyVal k={`GST on room @ ${fo.room_tax_rate}%`} v={money(fo.room_tax)} />
                  <KeyVal k="GST on services" v={money(fo.service_tax)} />
                  {+fo.round_off !== 0 && <KeyVal k="Round off" v={money(fo.round_off)} />}
                  <KeyVal k="Total" v={money(fo.grand_total)} strong />
                </div>
                <div className={`rounded-xl p-4 ${fo.balance > 0.009 ? 'bg-amber-50' : fo.balance < -0.009 ? 'bg-violet-50' : 'bg-emerald-50'}`}>
                  <KeyVal k="Paid so far" v={money(fo.paid)} />
                  <div className="flex items-end justify-between mt-1"><span className="text-sm font-bold">{fo.balance > 0.009 ? 'Balance due' : fo.balance < -0.009 ? 'Refund due' : 'Fully paid'}</span><span className="text-2xl font-extrabold">{money(Math.abs(fo.balance))}</span></div>
                </div>
              </div>
              <div>
                <p className="label">Payments</p>
                {b.payments.map(p => (
                  <div key={p.id} className="flex justify-between text-sm py-1.5 border-b border-ink-100">
                    <span><Badge tone={p.kind === 'refund' ? 'violet' : p.kind === 'advance' ? 'blue' : 'green'}>{titleCase(p.kind)}</Badge> {titleCase(p.mode)} <span className="text-xs text-ink-400">· {dateTime(p.paid_at)} · {p.user_name}{p.reference && ` · ${p.reference}`}</span></span>
                    <b className={p.kind === 'refund' ? 'text-violet-700' : ''}>{p.kind === 'refund' ? '−' : ''}{money(p.amount)}</b>
                  </div>
                ))}
                {!b.payments.length && <p className="text-xs text-ink-400">No payments yet</p>}
              </div>
              {b.invoice && <p className="text-xs text-ink-500">Invoice {b.invoice.invoice_no} issued {dateTime(b.invoice.created_at)}</p>}
            </div>
          )}
          {tab === 'guests' && (
            <div className="card divide-y divide-ink-100">
              <div className="px-4 py-3 text-sm"><b>{b.guest_name}</b> <span className="text-ink-500">· primary guest · {b.nationality || '—'} · {b.id_type} {b.id_number || 'ID not recorded'}</span></div>
              {b.companions.map(c => <div key={c.id} className="px-4 py-3 text-sm">{c.name} <span className="text-ink-500">{c.age && `· ${c.age} yrs`}{c.relation && ` · ${c.relation}`}{c.id_number && ` · ${c.id_type || 'ID'} ${c.id_number}`}</span></div>)}
              {!b.companions.length && <p className="px-4 py-3 text-xs text-ink-400">No other guests recorded</p>}
            </div>
          )}
          {tab === 'info' && (
            <div className="card p-4 text-sm divide-y divide-ink-100">
              <KeyVal k="Booked via" v={`${SRC[b.source]}${b.source_ref ? ' · ' + b.source_ref : ''}`} />
              <KeyVal k="Purpose" v={b.purpose || '—'} />
              <KeyVal k="Arriving from" v={b.arriving_from || '—'} />
              <KeyVal k="Vehicle" v={b.vehicle_no || '—'} />
              <KeyVal k="Actual check-in" v={dateTime(b.actual_check_in)} />
              <KeyVal k="Actual check-out" v={dateTime(b.actual_check_out)} />
              <KeyVal k="Address" v={[b.guest_address, b.guest_city].filter(Boolean).join(', ') || '—'} />
            </div>
          )}
        </div>
      )}

      {/* ---------- action modals ---------- */}
      <Modal open={modal === 'checkin'} onClose={() => setModal(null)} title="Check in" size="md"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={() => run(() => api.post(`/bookings/${b.id}/check-in`, f))}>Check in</button></>}>
        {b && <div className="space-y-4">
          <Field label="Room">
            <select className="input" value={f.room_id || ''} onChange={e => setF({ ...f, room_id: e.target.value })}>
              <option value="">Choose a room…</option>
              {rooms.map(r => <option key={r.id} value={r.id}>{r.room_no} · {r.room_type} · {r.hk_status}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="ID type"><select className="input" value={f.id_type} onChange={e => setF({ ...f, id_type: e.target.value })}>{ID_TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
            <Field label="ID number" required={settings.id_required !== '0'}><input className="input" value={f.id_number} onChange={e => setF({ ...f, id_number: e.target.value })} /></Field>
            <Field label="Arriving from"><input className="input" value={f.arriving_from} onChange={e => setF({ ...f, arriving_from: e.target.value })} /></Field>
            <Field label="Vehicle no."><input className="input" value={f.vehicle_no} onChange={e => setF({ ...f, vehicle_no: e.target.value })} /></Field>
            <Field label="Early check-in charge (₹)" hint={`Policy: ${settings.early_checkin_charge_pct || 0}% of a night = ${money(nightRate * (+settings.early_checkin_charge_pct || 0) / 100)}`}><input type="number" className="input" value={f.early_checkin_charge} onChange={e => setF({ ...f, early_checkin_charge: e.target.value })} /></Field>
          </div>
        </div>}
      </Modal>

      <Modal open={modal === 'checkout'} onClose={() => setModal(null)} title="Check out & final bill" size="md"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={() => run(() => api.post(`/bookings/${b.id}/check-out`, { ...f, payment: { ...f.payment, amount: +f.payment?.amount || 0 } }), async () => { printInvoice((await api.get(`/bookings/${b.id}`)).data.data, settings, brand) })}>Check out & print invoice</button></>}>
        {b && fo && <div className="space-y-4">
          {today() < b.check_out_date && <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Early departure — the stay will be shortened to {nightsBetween(b.check_in_date, today() > b.check_in_date ? today() : addDays(b.check_in_date, 1))} night(s).</div>}
          {today() > b.check_out_date && <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Overstay — nights until today will be charged.</div>}
          <div className="rounded-xl bg-ink-50 p-4"><KeyVal k="Current bill" v={money(fo.grand_total)} /><KeyVal k="Paid" v={money(fo.paid)} /><KeyVal k="Balance" v={money(fo.balance)} strong /></div>
          <Field label="Late check-out charge (₹)" hint={`Policy: ${settings.late_checkout_charge_pct || 0}% of a night = ${money(nightRate * (+settings.late_checkout_charge_pct || 0) / 100)}`}><input type="number" className="input" value={f.late_checkout_charge} onChange={e => setF({ ...f, late_checkout_charge: e.target.value })} /></Field>
          <div className="grid grid-cols-[1fr_120px] gap-2">
            <Field label="Collect now (₹)"><input type="number" className="input" value={f.payment?.amount ?? ''} onChange={e => setF({ ...f, payment: { ...f.payment, amount: e.target.value } })} /></Field>
            <Field label="Mode"><select className="input" value={f.payment?.mode} onChange={e => setF({ ...f, payment: { ...f.payment, mode: e.target.value } })}>{MODES.map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.allow_balance} onChange={e => setF({ ...f, allow_balance: e.target.checked })} />Allow check-out with a pending balance (bill to company / collect later)</label>
        </div>}
      </Modal>

      <Modal open={modal === 'pay'} onClose={() => setModal(null)} title={f.kind === 'refund' ? 'Refund to guest' : f.kind === 'advance' ? 'Take advance' : 'Receive payment'} size="sm"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className={f.kind === 'refund' ? 'btn-danger' : 'btn-success'} disabled={busy} onClick={() => run(() => api.post(`/bookings/${b.id}/payments`, f))}>Save</button></>}>
        <div className="space-y-4">
          <Field label="Amount (₹)"><input type="number" autoFocus className="input text-lg" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Mode"><div className="flex gap-1.5 flex-wrap">{MODES.map(m => <button key={m} onClick={() => setF({ ...f, mode: m })} className={`h-9 px-3 rounded-lg border text-xs font-bold ${f.mode === m ? 'bg-ink-900 text-white border-ink-900' : 'border-ink-200'}`}>{m.toUpperCase()}</button>)}</div></Field>
          <Field label="Reference / note"><input className="input" value={f.reference || ''} onChange={e => setF({ ...f, reference: e.target.value })} placeholder="UPI txn id, card last 4…" /></Field>
        </div>
      </Modal>

      <Modal open={modal === 'charge'} onClose={() => setModal(null)} title="Add to room bill" size="sm"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={() => run(() => api.post(`/bookings/${b.id}/charges`, { ...f, rate: f.rate === '' ? undefined : f.rate }))}>Add charge</button></>}>
        <div className="space-y-4">
          <Field label="Service">
            <select className="input" value={f.service_id} onChange={e => { const sv = services?.find(x => String(x.id) === e.target.value); setF({ ...f, service_id: e.target.value, rate: sv ? sv.price : '', description: sv ? sv.name : f.description }) }}>
              <option value="">Custom charge…</option>
              {services?.map(sv => <option key={sv.id} value={sv.id}>{sv.name} · {money(sv.price)}/{sv.unit}</option>)}
            </select>
          </Field>
          {!f.service_id && <Field label="Description"><input className="input" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} placeholder="e.g. Damaged towel" /></Field>}
          <div className="grid grid-cols-3 gap-3">
            <Field label="Qty"><input type="number" min="1" className="input" value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} /></Field>
            <Field label="Rate (₹)" className="col-span-2"><input type="number" className="input" value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} /></Field>
          </div>
          <p className="text-sm text-right">Amount: <b>{money((+f.qty || 0) * (+f.rate || 0))}</b> + GST</p>
        </div>
      </Modal>

      <Modal open={modal === 'room'} onClose={() => setModal(null)} title={b?.room_id ? `Move from room ${b?.room_no}` : 'Assign room'} size="md"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-primary" disabled={busy || !f.room_id} onClick={() => run(() => (b.room_id || inHouse ? api.post(`/bookings/${b.id}/change-room`, f) : api.put(`/bookings/${b.id}`, { room_id: f.room_id })))}>Confirm</button></>}>
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 mb-4">
          {rooms.filter(r => r.id !== b?.room_id).map(r => (
            <button key={r.id} onClick={() => setF({ ...f, room_id: r.id })} className={`h-14 rounded-lg border text-left px-2 ${f.room_id === r.id ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-ink-200'}`}>
              <p className="font-extrabold">{r.room_no}</p><p className="text-[10px] text-ink-500 truncate">{r.room_type} · {money(r.effective_rate).replace('.00', '')}</p>
            </button>
          ))}
          {!rooms.length && <p className="col-span-5 text-sm text-ink-500">No free rooms for these dates.</p>}
        </div>
        {(b?.room_id || inHouse) && <>
          <label className="flex items-center gap-2 text-sm mb-3"><input type="checkbox" checked={!!f.apply_new_rate} onChange={e => setF({ ...f, apply_new_rate: e.target.checked })} />Apply the new room's rate</label>
          <Field label="Reason"><input className="input" value={f.reason || ''} onChange={e => setF({ ...f, reason: e.target.value })} placeholder="Upgrade, AC issue, guest request…" /></Field>
        </>}
      </Modal>

      <Modal open={modal === 'modify'} onClose={() => setModal(null)} title={inHouse ? 'Extend / shorten stay' : 'Modify booking'} size="md"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-primary" disabled={busy} onClick={() => run(() => api.put(`/bookings/${b.id}`, f))}>Save changes</button></>}>
        <div className="grid grid-cols-2 gap-3">
          {!inHouse && <Field label="Check-in"><input type="date" className="input" value={f.check_in_date || ''} onChange={e => setF({ ...f, check_in_date: e.target.value })} /></Field>}
          <Field label="Check-out"><input type="date" className="input" value={f.check_out_date || ''} onChange={e => setF({ ...f, check_out_date: e.target.value })} /></Field>
          {!inHouse && <>
            <Field label="Adults"><input type="number" className="input" value={f.adults} onChange={e => setF({ ...f, adults: e.target.value })} /></Field>
            <Field label="Children"><input type="number" className="input" value={f.children} onChange={e => setF({ ...f, children: e.target.value })} /></Field>
            <Field label="Rate / night"><input type="number" className="input" value={f.rate_per_night} onChange={e => setF({ ...f, rate_per_night: e.target.value })} /></Field>
            <Field label="Discount (₹)"><input type="number" className="input" value={f.discount_amount} onChange={e => setF({ ...f, discount_amount: e.target.value })} /></Field>
            <Field label="Expected arrival"><input type="time" className="input" value={f.expected_arrival} onChange={e => setF({ ...f, expected_arrival: e.target.value })} /></Field>
            <Field label="Special requests" className="col-span-2"><input className="input" value={f.special_requests} onChange={e => setF({ ...f, special_requests: e.target.value })} /></Field>
          </>}
        </div>
      </Modal>

      <Modal open={modal === 'cancel'} onClose={() => setModal(null)} title={f.type === 'no_show' ? 'Mark as no-show' : 'Cancel booking'} size="sm"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Back</button><button className="btn-danger" disabled={busy} onClick={() => run(() => api.post(`/bookings/${b.id}/cancel`, f))}>{f.type === 'no_show' ? 'Mark no-show' : 'Cancel booking'}</button></>}>
        <div className="space-y-4">
          <Field label="Reason" required><input className="input" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></Field>
          <Field label="Cancellation charge (₹)" hint={`Advance paid: ${money(fo?.paid || 0)}. Any excess is shown as a refund.`}><input type="number" className="input" value={f.charge} onChange={e => setF({ ...f, charge: e.target.value })} /></Field>
          {settings.cancellation_policy && <p className="text-xs text-ink-500">{settings.cancellation_policy}</p>}
        </div>
      </Modal>
    </Modal>
  )
}
