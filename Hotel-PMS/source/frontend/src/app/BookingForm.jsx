import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce, useAppSettings } from '../core/hooks'
import { useAuth } from '../core/auth'
import { money, today, addDays, nightsBetween } from '../core/format'
import { Modal, Field, Icon, Badge, Segmented, confirm, Spinner } from '../ui'

export const SOURCES = [['walk_in', 'Walk-in'], ['phone', 'Phone'], ['website', 'Website'], ['ota', 'OTA (MakeMyTrip, Booking.com…)'], ['agent', 'Travel agent'], ['corporate', 'Corporate']]
export const ID_TYPES = ['Aadhaar', 'Passport', 'Driving Licence', 'Voter ID', 'PAN', 'Other']
const blankGuest = { name: '', phone: '', email: '', city: '', nationality: 'Indian', id_type: 'Aadhaar', id_number: '', company: '', gstin: '', address: '' }

/** New booking / walk-in check-in. */
export default function BookingForm({ open, onClose, onSaved, initial = {} }) {
  const { can } = useAuth()
  const settings = useAppSettings()
  const { data: types } = useFetch(open ? '/room-types' : null)
  const [s, setS] = useState({})
  const [guest, setGuest] = useState(blankGuest)
  const [picked, setPicked] = useState(null)
  const [q, setQ] = useState('')
  const dq = useDebounce(q, 300)
  const [matches, setMatches] = useState([])
  const [companions, setCompanions] = useState([])
  const [advance, setAdvance] = useState({ amount: '', mode: 'upi', reference: '' })
  const [rooms, setRooms] = useState([])
  const [loadingRooms, setLoadingRooms] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    const ci = initial.check_in_date || today()
    setS({ check_in_date: ci, check_out_date: initial.check_out_date || addDays(ci, 1), adults: 2, children: 0, room_type_id: initial.room_type_id || '', room_id: initial.room_id ? String(initial.room_id) : '', rate_per_night: '', extra_adults: 0, extra_adult_rate: 0, extra_children: 0, extra_child_rate: 0, discount_amount: '', source: initial.walkIn ? 'walk_in' : 'phone', source_ref: '', meal_plan: 'EP', expected_arrival: '', special_requests: '', purpose: 'Leisure', status: 'confirmed' })
    setGuest(blankGuest); setPicked(initial.guest || null); setQ(''); setCompanions([]); setAdvance({ amount: '', mode: 'upi', reference: '' })
  }, [open]) // eslint-disable-line

  const nights = nightsBetween(s.check_in_date, s.check_out_date)
  const datesOk = !!(s.check_in_date && s.check_out_date && nights > 0)
  const valid = datesOk && !!(s.room_id || s.room_type_id)

  // available rooms for dates/type
  useEffect(() => {
    if (!open || !datesOk) return
    setLoadingRooms(true)
    api.get('/rooms/availability', { params: { from: s.check_in_date, to: s.check_out_date, room_type_id: s.room_type_id || undefined } })
      .then(r => { setRooms(r.data.data); if (s.room_id && !r.data.data.some(x => String(x.id) === String(s.room_id))) setS(p => ({ ...p, room_id: '' })) })
      .catch(() => setRooms([])).finally(() => setLoadingRooms(false))
  }, [open, s.check_in_date, s.check_out_date, s.room_type_id]) // eslint-disable-line

  // price quote when room / type / guests change
  useEffect(() => {
    if (!open || !valid || (!s.room_id && !s.room_type_id)) return
    api.get('/bookings/quote', { params: { from: s.check_in_date, to: s.check_out_date, room_id: s.room_id || undefined, room_type_id: s.room_id ? undefined : s.room_type_id, adults: s.adults, children: s.children } })
      .then(r => { const d = r.data.data; setS(p => ({ ...p, rate_per_night: d.rate_per_night, extra_adults: d.extra_adults, extra_adult_rate: d.extra_adult_rate, extra_children: d.extra_children, extra_child_rate: d.extra_child_rate })) })
      .catch(() => {})
  }, [open, s.room_id, s.room_type_id, s.adults, s.children, s.check_in_date, s.check_out_date]) // eslint-disable-line

  useEffect(() => {
    if (!dq || dq.length < 3 || picked) { setMatches([]); return }
    api.get('/guests/lookup', { params: { q: dq } }).then(r => setMatches(r.data.data)).catch(() => {})
  }, [dq, picked])

  const est = useMemo(() => {
    const room = nights * (+s.rate_per_night || 0)
    const extra = nights * ((+s.extra_adults || 0) * (+s.extra_adult_rate || 0) + (+s.extra_children || 0) * (+s.extra_child_rate || 0))
    const sub = Math.max(0, room + extra - (+s.discount_amount || 0))
    let slabs = []
    try { slabs = JSON.parse(settings.room_gst_slabs || '[]') } catch { /* */ }
    const per = nights ? sub / nights : 0
    const rate = settings.gst_enabled === '0' ? 0 : (slabs.find(x => x.upto === null || per <= x.upto)?.rate ?? 5)
    const tax = Math.round(sub * rate) / 100
    return { room, extra, sub, rate, tax, total: Math.round(sub + tax) }
  }, [s, nights, settings])

  const set = (k, v) => setS(p => ({ ...p, [k]: v }))
  const canCheckInNow = s.check_in_date === today() && s.room_id

  const submit = async (checkInNow, override = false) => {
    if (!picked && !guest.name.trim()) { toast.error('Enter the guest name or pick an existing guest'); return }
    setBusy(true)
    try {
      const body = { ...s, room_id: s.room_id || null, room_type_id: s.room_type_id || null, discount_amount: +s.discount_amount || 0,
        guest: picked ? { id: picked.id } : guest, companions: companions.filter(c => c.name), advance, check_in_now: checkInNow, override_flag: override }
      const r = await api.post('/bookings', body)
      toast.success(r.data.message)
      onSaved?.(r.data.data); onClose()
    } catch (e) {
      if (e.response?.status === 409) {
        const ok = await confirm({ title: 'Flagged guest', message: `${errMsg(e)} ${can('guest_flag') ? 'Do you want to continue anyway?' : 'Ask a manager to approve.'}`, danger: true, confirmText: 'Continue anyway' })
        if (ok && can('guest_flag')) { setBusy(false); return submit(checkInNow, true) }
      } else toast.error(errMsg(e))
    } finally { setBusy(false) }
  }

  const g = (k, v) => setGuest(p => ({ ...p, [k]: v }))
  const selectedRoom = rooms.find(r => String(r.id) === String(s.room_id))

  return (
    <Modal open={open} onClose={onClose} size="xl" title={initial.walkIn ? 'Walk-in check-in' : 'New booking'} subtitle="Choose dates and a room, then add the guest"
      footer={<>
        <div className="mr-auto text-sm text-ink-600">{valid ? <>{nights} night{nights > 1 ? 's' : ''} · est. <b className="text-ink-900">{money(est.total)}</b> incl. GST {est.rate}%</> : !(nights > 0) ? 'Check-out must be after check-in' : <span className="text-amber-700">Pick a room — or choose a room type to assign the room later</span>}</div>
        <button className="btn-secondary" onClick={onClose}>Cancel</button>
        {!initial.walkIn && <button className="btn-dark" disabled={busy || !valid} onClick={() => submit(false)}>Confirm booking</button>}
        {canCheckInNow && <button className="btn-primary" disabled={busy || !valid} onClick={() => submit(true)}><Icon name="key" size={15} />Check in now</button>}
      </>}>
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Stay</p>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Check-in"><input type="date" className="input" value={s.check_in_date || ''} min={initial.walkIn ? today() : today()} onChange={e => { set('check_in_date', e.target.value); if (e.target.value >= s.check_out_date) set('check_out_date', addDays(e.target.value, 1)) }} /></Field>
            <Field label="Check-out"><input type="date" className="input" value={s.check_out_date || ''} min={addDays(s.check_in_date, 1)} onChange={e => set('check_out_date', e.target.value)} /></Field>
            <Field label="Nights"><input className="input" readOnly value={datesOk ? nights : '—'} /></Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Adults"><input type="number" min="1" className="input" value={s.adults ?? 1} onChange={e => set('adults', +e.target.value)} /></Field>
            <Field label="Children"><input type="number" min="0" className="input" value={s.children ?? 0} onChange={e => set('children', +e.target.value)} /></Field>
            <Field label="Room type"><select className="input" value={s.room_type_id || ''} onChange={e => setS(p => ({ ...p, room_type_id: e.target.value, room_id: '' }))}><option value="">Any</option>{types?.filter(t => +t.is_active).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
          </div>
          <div>
            <div className="flex items-center justify-between"><p className="label !mb-1.5">Room {loadingRooms && <Spinner size={12} className="inline ml-1" />}</p><span className="text-[11px] text-ink-500">{rooms.length} free for these dates</span></div>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 max-h-[150px] overflow-y-auto p-0.5">
              <button onClick={() => set('room_id', '')} className={`h-12 rounded-lg border text-xs font-semibold ${!s.room_id ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-ink-200 text-ink-500'}`}>Assign later</button>
              {rooms.map(r => (
                <button key={r.id} onClick={() => set('room_id', String(r.id))} title={`${r.room_type} · ${money(r.effective_rate)}`}
                  className={`h-12 rounded-lg border text-left px-2 ${String(s.room_id) === String(r.id) ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-ink-200 hover:border-ink-400'}`}>
                  <p className="text-sm font-extrabold leading-none">{r.room_no}</p><p className="text-[10px] text-ink-500 truncate mt-1">{r.room_type}</p>
                </button>
              ))}
            </div>
            {selectedRoom && <p className="text-xs text-ink-500 mt-1.5">{selectedRoom.room_type} · {selectedRoom.floor} floor · {+selectedRoom.is_ac ? 'AC' : 'Non-AC'} · sleeps {selectedRoom.max_occupancy}{selectedRoom.hk_status !== 'clean' && selectedRoom.hk_status !== 'inspected' && <Badge tone="amber" className="ml-1">Room is {selectedRoom.hk_status}</Badge>}</p>}
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Rate / night (₹)"><input type="number" className="input" value={s.rate_per_night} onChange={e => set('rate_per_night', e.target.value)} /></Field>
            <Field label={`Extra adults × ₹${+s.extra_adult_rate || 0}`}><input type="number" min="0" className="input" value={s.extra_adults} onChange={e => set('extra_adults', +e.target.value)} /></Field>
            <Field label="Discount (₹, total)"><input type="number" className="input" value={s.discount_amount} onChange={e => set('discount_amount', e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Booking source"><select className="input" value={s.source} onChange={e => set('source', e.target.value)}>{SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label={s.source === 'ota' ? 'OTA & booking ID' : 'Reference'}><input className="input" value={s.source_ref} onChange={e => set('source_ref', e.target.value)} placeholder={s.source === 'ota' ? 'MakeMyTrip #1234567' : ''} /></Field>
            <Field label="Meal plan"><Segmented size="sm" value={s.meal_plan} onChange={v => set('meal_plan', v)} options={['EP', 'CP', 'MAP', 'AP']} /></Field>
            <Field label="Expected arrival"><input type="time" className="input" value={s.expected_arrival} onChange={e => set('expected_arrival', e.target.value)} /></Field>
          </div>
          <Field label="Special requests"><input className="input" value={s.special_requests} onChange={e => set('special_requests', e.target.value)} placeholder="Early check-in, extra bed, ground floor…" /></Field>
        </div>

        <div className="space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Guest</p>
          {picked ? (
            <div className={`rounded-xl border p-4 ${+picked.is_blacklisted ? 'border-red-300 bg-red-50' : 'border-ink-200'}`}>
              <div className="flex items-start justify-between">
                <div><p className="font-bold">{picked.name} {+picked.is_vip ? <Badge tone="brand">VIP</Badge> : null} {+picked.is_blacklisted ? <Badge tone="red">Flagged</Badge> : null}</p>
                  <p className="text-sm text-ink-500">{picked.phone} {picked.city && `· ${picked.city}`}</p>
                  <p className="text-xs text-ink-500 mt-1">{picked.total_stays} previous stays {picked.id_number && `· ${picked.id_type} ${picked.id_number}`}</p></div>
                <button className="btn-ghost btn-xs" onClick={() => setPicked(null)}>Change</button>
              </div>
            </div>
          ) : (
            <>
              <div className="relative">
                <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                <input className="input pl-9" placeholder="Returning guest? Search mobile or name" value={q} onChange={e => setQ(e.target.value)} />
                {matches.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full bg-white rounded-xl shadow-pop py-1 max-h-60 overflow-y-auto">
                    {matches.map(m => <button key={m.id} onClick={() => { setPicked(m); setQ('') }} className="w-full text-left px-3 py-2 hover:bg-ink-50 text-sm"><b>{m.name}</b> <span className="text-ink-500">· {m.phone} · {m.total_stays} stays</span>{+m.is_blacklisted ? <Badge tone="red" className="ml-1">Flagged</Badge> : null}</button>)}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Full name" required className="col-span-2"><input className="input" value={guest.name} onChange={e => g('name', e.target.value)} /></Field>
                <Field label="Mobile"><input className="input" value={guest.phone} onChange={e => g('phone', e.target.value)} /></Field>
                <Field label="Email"><input className="input" value={guest.email} onChange={e => g('email', e.target.value)} /></Field>
                <Field label="City"><input className="input" value={guest.city} onChange={e => g('city', e.target.value)} /></Field>
                <Field label="Nationality"><input className="input" value={guest.nationality} onChange={e => g('nationality', e.target.value)} /></Field>
                <Field label="ID type"><select className="input" value={guest.id_type} onChange={e => g('id_type', e.target.value)}>{ID_TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
                <Field label="ID number" hint={canCheckInNow ? 'Required for check-in' : ''}><input className="input" value={guest.id_number} onChange={e => g('id_number', e.target.value)} /></Field>
                <Field label="Company (optional)"><input className="input" value={guest.company} onChange={e => g('company', e.target.value)} /></Field>
                <Field label="Company GSTIN"><input className="input" value={guest.gstin} onChange={e => g('gstin', e.target.value)} /></Field>
              </div>
            </>
          )}
          <div>
            <div className="flex items-center justify-between"><p className="label !mb-1.5">Other guests in the room</p><button className="btn-ghost btn-xs" onClick={() => setCompanions(c => [...c, { name: '', age: '', relation: '' }])}><Icon name="plus" size={12} />Add</button></div>
            {companions.map((c, i) => (
              <div key={i} className="grid grid-cols-[1fr_64px_110px_28px] gap-2 mb-1.5">
                <input className="input input-sm" placeholder="Name" value={c.name} onChange={e => setCompanions(cs => cs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <input className="input input-sm" placeholder="Age" value={c.age} onChange={e => setCompanions(cs => cs.map((x, j) => (j === i ? { ...x, age: e.target.value } : x)))} />
                <input className="input input-sm" placeholder="Relation" value={c.relation} onChange={e => setCompanions(cs => cs.map((x, j) => (j === i ? { ...x, relation: e.target.value } : x)))} />
                <button className="text-ink-400 hover:text-red-600" onClick={() => setCompanions(cs => cs.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-ink-50 p-4 space-y-3">
            <div className="flex justify-between text-sm"><span className="text-ink-600">Room {nights} × {money(s.rate_per_night || 0)}</span><span>{money(est.room)}</span></div>
            {est.extra > 0 && <div className="flex justify-between text-sm"><span className="text-ink-600">Extra persons</span><span>{money(est.extra)}</span></div>}
            {+s.discount_amount > 0 && <div className="flex justify-between text-sm"><span className="text-ink-600">Discount</span><span>−{money(s.discount_amount)}</span></div>}
            <div className="flex justify-between text-sm"><span className="text-ink-600">GST @ {est.rate}%</span><span>{money(est.tax)}</span></div>
            <div className="flex justify-between font-extrabold"><span>Estimated total</span><span>{money(est.total)}</span></div>
            <div className="grid grid-cols-[1fr_110px] gap-2 pt-1">
              <input type="number" className="input" placeholder={`Advance (suggested ${money(Math.round(est.total * (+settings.advance_required_pct || 0) / 100))})`} value={advance.amount} onChange={e => setAdvance({ ...advance, amount: e.target.value })} />
              <select className="input" value={advance.mode} onChange={e => setAdvance({ ...advance, mode: e.target.value })}>{['upi', 'cash', 'card', 'bank'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
