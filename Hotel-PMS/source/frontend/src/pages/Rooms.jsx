import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg, fileUrl } from '../core/api'
import { useFetch } from '../core/hooks'
import { money, date, dateShort, titleCase } from '../core/format'
import { PageHeader, Tabs, DataTable, Badge, Modal, Field, Icon, RowActions, confirm, Toggle, Loading, KeyVal } from '../ui'
import ImageUpload from '../ui/ImageUpload'
import CrudPage from '../ui/CrudPage'

const ST = { available: ['green', 'Available'], occupied: ['brand', 'Occupied'], maintenance: ['amber', 'Maintenance'], blocked: ['gray', 'Blocked'] }
const HK = { clean: ['green', 'Clean'], inspected: ['green', 'Inspected'], dirty: ['red', 'Dirty'], in_progress: ['amber', 'Cleaning'] }

function RoomForm({ open, initial, types, onClose, onSaved }) {
  const [f, setF] = useState(null)
  useEffect(() => { if (open) setF(initial?.id ? { ...initial, rate: initial.rate ?? '', images: initial.images || [] } : { room_no: '', floor: 'Ground', room_type_id: types?.[0]?.id || '', rate: '', max_occupancy: 2, is_ac: 1, amenities: '', notes: '', sort_order: 0, images: [] }) }, [open]) // eslint-disable-line
  if (!f) return null
  const save = async () => {
    try { const body = { ...f, rate: f.rate === '' ? null : f.rate }; f.id ? await api.put(`/rooms/${f.id}`, body) : await api.post('/rooms', body); toast.success('Room saved'); onSaved(); onClose() } catch (e) { toast.error(errMsg(e)) }
  }
  const s = (k, v) => setF(p => ({ ...p, [k]: v }))
  const type = types?.find(t => String(t.id) === String(f.room_type_id))
  return (
    <Modal open={open} onClose={onClose} title={f.id ? `Edit room ${f.room_no}` : 'Add room'}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save room</button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Room number" required><input className="input" value={f.room_no} onChange={e => s('room_no', e.target.value)} /></Field>
        <Field label="Floor"><input className="input" value={f.floor} onChange={e => s('floor', e.target.value)} placeholder="Ground, First…" /></Field>
        <Field label="Room type" required><select className="input" value={f.room_type_id} onChange={e => s('room_type_id', e.target.value)}>{types?.map(t => <option key={t.id} value={t.id}>{t.name} · {money(t.base_rate)}</option>)}</select></Field>
        <Field label="Tariff override (₹)" hint={`Leave blank to use the type rate${type ? ` (${money(type.base_rate)})` : ''}`}><input type="number" className="input" value={f.rate} onChange={e => s('rate', e.target.value)} /></Field>
        <Field label="Max occupancy"><input type="number" className="input" value={f.max_occupancy} onChange={e => s('max_occupancy', e.target.value)} /></Field>
        <Field label="Display order"><input type="number" className="input" value={f.sort_order} onChange={e => s('sort_order', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Toggle checked={!!+f.is_ac} onChange={v => s('is_ac', v ? 1 : 0)} label="Air-conditioned" /></div>
        <Field label="Facilities" className="sm:col-span-2"><input className="input" value={f.amenities || ''} onChange={e => s('amenities', e.target.value)} placeholder="Balcony, bathtub, valley view…" /></Field>
        <Field label="Photos" className="sm:col-span-2">
          <div className="flex flex-wrap gap-2 mb-2">{f.images.map((p, i) => <div key={i} className="relative"><img src={fileUrl(p)} className="w-20 h-16 object-cover rounded-lg" alt="" /><button className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-white shadow text-red-600" onClick={() => s('images', f.images.filter((_, j) => j !== i))}><Icon name="x" size={12} /></button></div>)}</div>
          <ImageUpload value="" folder="rooms" label="Add photo" onChange={p => p && s('images', [...f.images, p])} />
        </Field>
        <Field label="Internal notes" className="sm:col-span-2"><input className="input" value={f.notes || ''} onChange={e => s('notes', e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

function RoomDrawer({ id, onClose }) {
  const { data: r, loading } = useFetch(id ? `/rooms/${id}` : null)
  return (
    <Modal open={!!id} onClose={onClose} side size="md" title={r ? `Room ${r.room_no}` : 'Room'} subtitle={r ? `${r.room_type} · ${r.floor} floor` : ''}>
      {loading || !r ? <Loading /> : (
        <div className="space-y-5">
          {r.images.length > 0 && <div className="grid grid-cols-3 gap-2">{r.images.map((p, i) => <img key={i} src={fileUrl(p)} className="w-full h-24 object-cover rounded-lg" alt="" />)}</div>}
          <div className="card p-4 divide-y divide-ink-100 text-sm">
            <KeyVal k="Tariff" v={`${money(r.effective_rate)} / night`} />
            <KeyVal k="Status" v={<Badge tone={ST[r.status]?.[0]}>{ST[r.status]?.[1]}</Badge>} />
            <KeyVal k="Housekeeping" v={<Badge tone={HK[r.hk_status]?.[0]}>{HK[r.hk_status]?.[1]}</Badge>} />
            <KeyVal k="Sleeps" v={`${r.max_occupancy} · ${+r.is_ac ? 'AC' : 'Non-AC'}`} />
            {r.amenities && <KeyVal k="Facilities" v={r.amenities} />}
          </div>
          <div><p className="label">Upcoming</p>{r.upcoming.map(b => <p key={b.id} className="text-sm py-1.5 border-b border-ink-100">{dateShort(b.check_in_date)} → {dateShort(b.check_out_date)} · <b>{b.guest_name}</b> <span className="text-xs text-ink-500">{titleCase(b.status)}</span></p>)}{!r.upcoming.length && <p className="text-xs text-ink-400">Nothing booked</p>}</div>
          <div><p className="label">Recent guests</p>{r.history.map(b => <p key={b.id} className="text-sm py-1.5 border-b border-ink-100">{dateShort(b.check_in_date)} → {dateShort(b.check_out_date)} · {b.guest_name}</p>)}</div>
          <div><p className="label">Cleaning log</p>{r.cleaning.map(c => <p key={c.id} className="text-xs py-1.5 border-b border-ink-100">{date(c.created_at)} · {titleCase(c.task_type)} · {titleCase(c.status)}{c.staff_name && ` · ${c.staff_name}`}</p>)}</div>
          <div><p className="label">Maintenance</p>{r.maintenance.map(m => <p key={m.id} className="text-xs py-1.5 border-b border-ink-100">{date(m.created_at)} · {m.title} · <b>{titleCase(m.status)}</b></p>)}{!r.maintenance.length && <p className="text-xs text-ink-400">No issues logged</p>}</div>
        </div>
      )}
    </Modal>
  )
}

function RoomList() {
  const { data: types } = useFetch('/room-types')
  const { data, loading, reload } = useFetch('/rooms/board')
  const [edit, setEdit] = useState(null)
  const [view, setView] = useState(null)
  const setStatus = async (r, status) => {
    const notes = status === 'available' ? '' : await confirm({ title: status === 'maintenance' ? `Put room ${r.room_no} under maintenance?` : `Block room ${r.room_no}?`, input: true, label: 'Reason', confirmText: 'Confirm' })
    if (notes === null) return
    try { const res = await api.post(`/rooms/${r.id}/status`, { status, notes }); toast.success(res.data.message); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const remove = async r => {
    if (!(await confirm({ title: `Remove room ${r.room_no}?`, danger: true, confirmText: 'Remove' }))) return
    try { await api.delete(`/rooms/${r.id}`); toast.success('Room removed'); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  return (
    <div className="card">
      <div className="flex justify-between items-center p-3 border-b border-ink-100">
        <p className="text-sm text-ink-500">{data?.rooms?.length || 0} rooms · {data?.floors?.length || 0} floors</p>
        <button className="btn-primary" onClick={() => setEdit({})}><Icon name="plus" size={16} />Add room</button>
      </div>
      <DataTable loading={loading} rows={data?.rooms || []} onRowClick={r => setView(r.id)} columns={[
        { key: 'room_no', label: 'Room', render: r => <div className="flex items-center gap-3">{r.images[0] ? <img src={fileUrl(r.images[0])} className="w-12 h-9 rounded-md object-cover" alt="" /> : <div className="w-12 h-9 rounded-md bg-ink-100 flex items-center justify-center text-ink-400"><Icon name="bed" size={16} /></div>}<div><p className="font-extrabold">{r.room_no}</p><p className="text-xs text-ink-500">{r.floor} floor</p></div></div> },
        { key: 'room_type', label: 'Type', render: r => <span>{r.room_type} <span className="text-xs text-ink-500">· {+r.is_ac ? 'AC' : 'Non-AC'} · sleeps {r.max_occupancy}</span></span> },
        { key: 'rate', label: 'Tariff', align: 'right', render: r => <span>{money(r.effective_rate)}{r.rate !== null && r.rate !== '' && <span className="text-[10px] text-ink-400 block">custom</span>}</span> },
        { key: 'status', label: 'Status', render: r => <Badge tone={ST[r.display_status === 'reserved' ? 'available' : r.display_status]?.[0]} dot>{r.display_status === 'reserved' ? 'Arriving today' : ST[r.display_status]?.[1]}</Badge> },
        { key: 'hk', label: 'Cleaning', render: r => <Badge tone={HK[r.hk_status]?.[0]}>{HK[r.hk_status]?.[1]}</Badge> },
        { key: '_a', label: '', align: 'right', render: r => <RowActions items={[
          { label: 'Edit room', icon: 'edit', onClick: () => setEdit(r) },
          { label: 'Put under maintenance', icon: 'wrench', onClick: () => setStatus(r, 'maintenance'), hidden: r.status !== 'available' },
          { label: 'Block room', icon: 'ban', onClick: () => setStatus(r, 'blocked'), hidden: r.status !== 'available' },
          { label: 'Make available', icon: 'check', onClick: () => setStatus(r, 'available'), hidden: !['maintenance', 'blocked'].includes(r.status) },
          { divider: true }, { label: 'Remove room', icon: 'trash', danger: true, onClick: () => remove(r) },
        ]} /> },
      ]} />
      <RoomForm open={!!edit} initial={edit} types={types} onClose={() => setEdit(null)} onSaved={reload} />
      <RoomDrawer id={view} onClose={() => setView(null)} />
    </div>
  )
}

export default function Rooms() {
  const [tab, setTab] = useState('rooms')
  return (
    <div>
      {tab === 'rooms' && <PageHeader title="Rooms & room types" subtitle="Every room with its tariff, status and cleaning state" />}
      {tab === 'rooms' && <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ key: 'rooms', label: 'Rooms', icon: 'bed' }, { key: 'types', label: 'Room types & tariffs', icon: 'layers' }]} />}
      {tab === 'rooms' ? <RoomList /> : (
        <CrudPage title="Room types & tariffs" subtitle="Base tariff, occupancy and extra-person charges per category" endpoint="/room-types" singular="Room type" perm="rooms" paginate={false}
          headerExtra={<Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ key: 'rooms', label: 'Rooms', icon: 'bed' }, { key: 'types', label: 'Room types & tariffs', icon: 'layers' }]} />}
          columns={[
            { key: 'name', label: 'Type', render: t => <div><p className="font-semibold">{t.name}</p><p className="text-xs text-ink-500 max-w-md truncate">{t.description}</p></div> },
            { key: 'base_rate', label: 'Tariff / night', align: 'right', money: true, render: t => <b>{money(t.base_rate)}</b> },
            { key: 'occ', label: 'Occupancy', render: t => `${t.max_adults} adults + ${t.max_children} child` },
            { key: 'extra', label: 'Extra person', render: t => <span className="text-xs">Adult {money(t.extra_adult_rate)} · Child {money(t.extra_child_rate)}</span> },
            { key: 'room_count', label: 'Rooms', render: t => <Badge>{t.room_count}</Badge> },
            { key: 'is_active', label: '', render: t => !+t.is_active && <Badge>Inactive</Badge> },
          ]}
          fields={[
            { name: 'name', label: 'Type name', required: true, span: 2 },
            { name: 'base_rate', label: 'Tariff per night (₹)', type: 'money', required: true },
            { name: 'sort_order', label: 'Display order', type: 'number', default: 0 },
            { name: 'max_adults', label: 'Adults included', type: 'number', default: 2 },
            { name: 'max_children', label: 'Children included', type: 'number', default: 1 },
            { name: 'extra_adult_rate', label: 'Extra adult per night (₹)', type: 'money' },
            { name: 'extra_child_rate', label: 'Extra child per night (₹)', type: 'money' },
            { name: 'amenities', label: 'Amenities', span: 2, placeholder: 'AC, Wi-Fi, TV…' },
            { name: 'description', label: 'Description', type: 'textarea' },
            { name: 'is_active', label: 'Active (bookable)', type: 'toggle' },
          ]} />
      )}
    </div>
  )
}
