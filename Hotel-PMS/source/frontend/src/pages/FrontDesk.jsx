import { useState } from 'react'
import { useFetch } from '../core/hooks'
import { useAuth } from '../core/auth'
import { money, dateShort, time, today } from '../core/format'
import { PageHeader, Tabs, Badge, Loading, Icon, EmptyState, Modal, StatusBadge } from '../ui'
import BookingDrawer, { BK_ST } from '../app/BookingDrawer'
import BookingForm from '../app/BookingForm'
import api, { errMsg } from '../core/api'
import toast from 'react-hot-toast'

const ST = {
  available: { cls: 'bg-white border-ink-200', dot: 'bg-emerald-500', label: 'Available' },
  reserved: { cls: 'bg-sky-50 border-sky-300', dot: 'bg-sky-500', label: 'Arriving today' },
  occupied: { cls: 'bg-brand-600 border-brand-600 text-white', dot: 'bg-white', label: 'Occupied' },
  maintenance: { cls: 'bg-ink-100 border-ink-300 text-ink-500', dot: 'bg-ink-500', label: 'Maintenance' },
  blocked: { cls: 'bg-ink-100 border-ink-300 text-ink-500', dot: 'bg-ink-400', label: 'Blocked' },
}
const HK = { clean: ['Clean', 'text-emerald-600'], inspected: ['Inspected', 'text-emerald-600'], dirty: ['Dirty', 'text-red-600'], in_progress: ['Cleaning', 'text-amber-600'] }

function RoomBoard({ onOpenBooking, onNew }) {
  const { data, loading, reload } = useFetch('/rooms/board', null, { interval: 30000 })
  const { can } = useAuth()
  const [floor, setFloor] = useState('all')
  const [sel, setSel] = useState(null)
  if (loading && !data) return <Loading />
  const rooms = (data?.rooms || []).filter(r => floor === 'all' || r.floor === floor)
  const byFloor = rooms.reduce((a, r) => { (a[r.floor] = a[r.floor] || []).push(r); return a }, {})
  const setHk = async (room, hk) => { try { const r = await api.post(`/housekeeping/rooms/${room.id}`, { hk_status: hk }); toast.success(r.data.message); setSel(null); reload() } catch (e) { toast.error(errMsg(e)) } }
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button className={`chip ${floor === 'all' ? 'chip-active' : ''}`} onClick={() => setFloor('all')}>All floors</button>
        {data?.floors.map(f => <button key={f} className={`chip ${floor === f ? 'chip-active' : ''}`} onClick={() => setFloor(f)}>{f} floor</button>)}
        <div className="flex-1" />
        <div className="flex flex-wrap gap-3 text-xs text-ink-600">
          {Object.entries(ST).map(([k, v]) => <span key={k} className="inline-flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${v.dot === 'bg-white' ? 'bg-brand-600' : v.dot}`} />{v.label} {data?.counts?.[k] || 0}</span>)}
          <span className="inline-flex items-center gap-1.5"><Icon name="broom" size={12} className="text-red-500" />Dirty {data?.counts?.dirty || 0}</span>
        </div>
      </div>
      {Object.entries(byFloor).map(([fl, rs]) => (
        <div key={fl} className="mb-6">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-400 mb-2">{fl} floor</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
            {rs.map(r => {
              const s = ST[r.display_status] || ST.available
              const occ = r.display_status === 'occupied'
              return (
                <button key={r.id} onClick={() => (r.stay ? onOpenBooking(r.stay.id) : r.arrival ? onOpenBooking(r.arrival.id) : setSel(r))}
                  className={`relative text-left rounded-xl border-2 p-3.5 min-h-[124px] flex flex-col transition hover:shadow-pop ${s.cls}`}>
                  <div className="flex items-start justify-between">
                    <span className="text-xl font-extrabold tracking-tight">{r.room_no}</span>
                    <span className={`text-[10px] font-bold uppercase ${occ ? 'text-white/80' : HK[r.hk_status]?.[1]}`}>{HK[r.hk_status]?.[0]}</span>
                  </div>
                  <p className={`text-[11px] ${occ ? 'text-white/75' : 'text-ink-500'}`}>{r.room_type}{!+r.is_ac && ' · Non-AC'}</p>
                  <div className="mt-auto pt-2">
                    {r.stay ? <>
                      <p className="text-sm font-bold truncate">{+r.stay.is_vip ? '★ ' : ''}{r.stay.guest_name}</p>
                      <p className="text-[11px] text-white/80">till {dateShort(r.stay.check_out_date)} · {r.stay.adults + +r.stay.children} pax</p>
                      {r.stay.due_out && <span className="absolute -top-2 left-3 badge bg-amber-400 text-amber-950">Due out</span>}
                    </> : r.arrival ? <>
                      <p className="text-sm font-bold truncate text-sky-900">{r.arrival.guest_name}</p>
                      <p className="text-[11px] text-sky-700">arriving{r.arrival.expected_arrival ? ` ~${r.arrival.expected_arrival}` : ' today'}</p>
                    </> : <p className="text-xs font-semibold">{s.label}{r.status !== 'available' && r.notes ? ` · ${r.notes}` : ''}</p>}
                  </div>
                  {r.open_tasks > 0 && !occ && <span className="absolute bottom-2 right-2 text-ink-400" title="Open housekeeping task"><Icon name="broom" size={13} /></span>}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <Modal open={!!sel} onClose={() => setSel(null)} size="sm" title={sel ? `Room ${sel.room_no}` : ''} subtitle={sel ? `${sel.room_type} · ${sel.floor} floor · ${money(sel.effective_rate)} / night` : ''}>
        {sel && <div className="space-y-2">
          {sel.status === 'available' && can('frontdesk') && <button className="btn-primary w-full justify-start" onClick={() => { setSel(null); onNew({ room_id: sel.id, walkIn: true, room_type_id: sel.room_type_id }) }}><Icon name="key" size={16} />Walk-in check-in</button>}
          {sel.status === 'available' && <button className="btn-secondary w-full justify-start" onClick={() => { setSel(null); onNew({ room_id: sel.id, room_type_id: sel.room_type_id }) }}><Icon name="calendar" size={16} />Book this room</button>}
          {sel.hk_status !== 'clean' && sel.hk_status !== 'inspected' && <button className="btn-secondary w-full justify-start" onClick={() => setHk(sel, 'clean')}><Icon name="check" size={16} />Mark clean</button>}
          {sel.hk_status === 'clean' && <button className="btn-secondary w-full justify-start" onClick={() => setHk(sel, 'dirty')}><Icon name="broom" size={16} />Mark dirty</button>}
          {sel.status !== 'available' && <p className="text-sm text-ink-500 pt-2">This room is under {sel.status}. Release it from Rooms or Housekeeping → Maintenance.</p>}
        </div>}
      </Modal>
    </div>
  )
}

function List({ rows, kind, onOpen }) {
  if (!rows.length) return <div className="card"><EmptyState icon={kind === 'arrivals' ? 'logIn' : 'logout'} title={kind === 'arrivals' ? 'No more arrivals today' : kind === 'departures' ? 'No pending departures' : 'Nobody here'} /></div>
  return (
    <div className="card divide-y divide-ink-100">
      {rows.map(b => (
        <button key={b.id} onClick={() => onOpen(b.id)} className="w-full flex flex-wrap items-center gap-4 px-5 py-3.5 text-left hover:bg-ink-50">
          <div className="w-14 h-12 rounded-lg bg-ink-100 flex flex-col items-center justify-center shrink-0"><span className="text-[9px] uppercase font-bold text-ink-400">Room</span><span className="font-extrabold">{b.room_no || '—'}</span></div>
          <div className="flex-1 min-w-[180px]">
            <p className="font-semibold">{b.guest_name} {+b.is_vip ? <Badge tone="brand">VIP</Badge> : null} {+b.is_blacklisted ? <Badge tone="red">Flagged</Badge> : null}</p>
            <p className="text-xs text-ink-500">{b.booking_no} · {b.room_type} · {dateShort(b.check_in_date)} → {dateShort(b.check_out_date)} · {b.adults}A{+b.children ? ` ${b.children}C` : ''}{b.expected_arrival && kind === 'arrivals' ? ` · ETA ${b.expected_arrival}` : ''}</p>
            {b.special_requests && <p className="text-xs text-amber-700 mt-0.5">» {b.special_requests}</p>}
          </div>
          <div className="text-right">
            <p className="text-xs text-ink-500">{b.balance > 0 ? 'Balance' : 'Paid'}</p>
            <p className={`font-bold ${b.balance > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{money(Math.abs(b.balance))}</p>
          </div>
          <StatusBadge status={b.status} map={BK_ST} />
          {kind === 'arrivals' && b.check_in_date < today() && <Badge tone="red">Late</Badge>}
        </button>
      ))}
    </div>
  )
}

export default function FrontDesk() {
  const [tab, setTab] = useState('board')
  const [open, setOpen] = useState(null)
  const [form, setForm] = useState(null)
  const [key, setKey] = useState(0)
  const { data } = useFetch('/frontdesk/today', { k: key }, { interval: 30000 })
  const refresh = () => setKey(k => k + 1)
  return (
    <div>
      <PageHeader title="Front desk" subtitle="Room board, today's arrivals & departures and in-house guests"
        actions={<>
          <button className="btn-secondary" onClick={() => setForm({ walkIn: true })}><Icon name="key" size={16} />Walk-in</button>
          <button className="btn-primary" onClick={() => setForm({})}><Icon name="plus" size={16} />New booking</button>
        </>} />
      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[
        { key: 'board', label: 'Room board', icon: 'layers' },
        { key: 'arrivals', label: 'Arrivals', icon: 'logIn', count: data?.arrivals.length },
        { key: 'departures', label: 'Departures', icon: 'logout', count: data?.departures.length },
        { key: 'inhouse', label: 'In house', icon: 'bed', count: data?.in_house.length },
        { key: 'out', label: 'Checked out today', icon: 'checkCircle', count: data?.checked_out.length },
      ]} />
      {tab === 'board' && <RoomBoard key={key} onOpenBooking={setOpen} onNew={setForm} />}
      {tab !== 'board' && !data && <Loading />}
      {tab === 'arrivals' && data && <List rows={data.arrivals} kind="arrivals" onOpen={setOpen} />}
      {tab === 'departures' && data && <List rows={data.departures} kind="departures" onOpen={setOpen} />}
      {tab === 'inhouse' && data && <List rows={data.in_house} kind="inhouse" onOpen={setOpen} />}
      {tab === 'out' && data && (
        <div className="card divide-y divide-ink-100">
          {data.checked_out.map(b => <button key={b.id} onClick={() => setOpen(b.id)} className="w-full flex justify-between px-5 py-3 text-sm text-left hover:bg-ink-50"><span><b>{b.guest_name}</b> <span className="text-ink-500">· Room {b.room_no} · left {time(b.actual_check_out)}</span></span><StatusBadge status={b.status} map={BK_ST} /></button>)}
          {!data.checked_out.length && <EmptyState compact icon="checkCircle" title="No check-outs yet today" />}
        </div>
      )}
      <BookingDrawer id={open} onClose={() => setOpen(null)} onChanged={refresh} />
      <BookingForm open={!!form} initial={form || {}} onClose={() => setForm(null)} onSaved={b => { refresh(); setOpen(b.id) }} />
    </div>
  )
}
