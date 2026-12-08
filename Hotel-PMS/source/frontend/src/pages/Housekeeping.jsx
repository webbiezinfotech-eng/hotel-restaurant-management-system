import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch } from '../core/hooks'
import { useAuth } from '../core/auth'
import { dateTime, date, time, titleCase, today, ago } from '../core/format'
import { PageHeader, Tabs, Badge, Loading, Modal, Field, Icon, DataTable, Pagination, StatusBadge, EmptyState, Segmented, StatCard, RowActions } from '../ui'
import CrudPage from '../ui/CrudPage'

const HK = {
  dirty: { label: 'Dirty', cls: 'border-red-300 bg-red-50', badge: 'red' },
  in_progress: { label: 'Cleaning', cls: 'border-amber-300 bg-amber-50', badge: 'amber' },
  clean: { label: 'Clean', cls: 'border-emerald-300 bg-white', badge: 'green' },
  inspected: { label: 'Inspected', cls: 'border-emerald-500 bg-emerald-50', badge: 'green' },
}
const TASK_ST = { pending: ['amber', 'To do'], in_progress: ['blue', 'In progress'], done: ['green', 'Done'], verified: ['dark', 'Verified'] }
const TYPES = [['cleaning', 'Cleaning'], ['deep_clean', 'Deep clean'], ['turndown', 'Turndown'], ['linen_change', 'Linen change'], ['inspection', 'Inspection']]

function Board() {
  const { data, loading, reload } = useFetch('/housekeeping/board', null, { interval: 30000 })
  const [floorF, setFloorF] = useState('all')
  const [sel, setSel] = useState(null)
  const set = async (r, hk) => { try { const res = await api.post(`/housekeeping/rooms/${r.id}`, { hk_status: hk }); toast.success(res.data.message); setSel(null); reload() } catch (e) { toast.error(errMsg(e)) } }
  if (loading && !data) return <Loading />
  const floors = [...new Set(data.rooms.map(r => r.floor))]
  const rooms = data.rooms.filter(r => floorF === 'all' || r.floor === floorF)
  return (
    <div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {Object.entries(HK).map(([k, v]) => <StatCard key={k} label={v.label} value={data.counts[k] || 0} icon={k === 'dirty' ? 'broom' : k === 'in_progress' ? 'clock' : 'checkCircle'} tone={v.badge === 'red' ? 'red' : v.badge === 'amber' ? 'amber' : 'green'} />)}
      </div>
      <div className="flex flex-wrap gap-1.5 mb-4"><button className={`chip ${floorF === 'all' ? 'chip-active' : ''}`} onClick={() => setFloorF('all')}>All floors</button>{floors.map(f => <button key={f} className={`chip ${floorF === f ? 'chip-active' : ''}`} onClick={() => setFloorF(f)}>{f}</button>)}</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
        {rooms.map(r => {
          const v = HK[r.hk_status] || HK.clean
          return (
            <button key={r.id} onClick={() => setSel(r)} className={`text-left rounded-xl border-2 p-3.5 min-h-[112px] flex flex-col hover:shadow-pop transition ${v.cls}`}>
              <div className="flex items-start justify-between"><span className="text-xl font-extrabold">{r.room_no}</span><Badge tone={v.badge}>{v.label}</Badge></div>
              <p className="text-[11px] text-ink-500">{r.room_type}</p>
              <div className="mt-auto pt-2 flex flex-wrap gap-1">
                {+r.occupied ? <Badge tone="brand">Occupied</Badge> : <Badge>Vacant</Badge>}
                {+r.departure_today > 0 && <Badge tone="amber">Due out</Badge>}
                {+r.arrival_today > 0 && <Badge tone="blue">Arrival</Badge>}
                {r.status === 'maintenance' && <Badge tone="gray">Maint.</Badge>}
              </div>
              {r.tasks.length > 0 && <p className="text-[10px] text-ink-500 mt-1 truncate"><Icon name="broom" size={10} className="inline" /> {r.tasks.map(t => `${titleCase(t.task_type)}${t.staff_name ? ' · ' + t.staff_name.split(' ')[0] : ''}`).join(', ')}</p>}
            </button>
          )
        })}
      </div>
      <Modal open={!!sel} onClose={() => setSel(null)} size="sm" title={sel ? `Room ${sel.room_no}` : ''} subtitle={sel ? `${sel.room_type} · currently ${HK[sel.hk_status]?.label}` : ''}>
        {sel && <div className="grid grid-cols-2 gap-2">
          {Object.entries(HK).map(([k, v]) => <button key={k} disabled={sel.hk_status === k} onClick={() => set(sel, k)} className={`h-12 rounded-xl border-2 font-bold text-sm disabled:opacity-40 ${v.cls}`}>{v.label}</button>)}
        </div>}
      </Modal>
    </div>
  )
}

function Tasks() {
  const { user, can } = useAuth()
  const [status, setStatus] = useState('open')
  const [mine, setMine] = useState(user?.role === 'housekeeping' && user?.designation !== 'Housekeeping Supervisor')
  const [page, setPage] = useState(1)
  const { data, meta, loading, reload } = useFetch('/housekeeping/tasks', { status, mine: mine ? 1 : '', page })
  const { data: staff } = useFetch('/staff/lookup', { role: 'housekeeping,manager,receptionist' })
  const { data: rooms } = useFetch('/rooms')
  const [f, setF] = useState(null)
  const move = async (t, st, extra = {}) => { try { await api.post(`/housekeeping/tasks/${t.id}/status`, { status: st, ...extra }); reload() } catch (e) { toast.error(errMsg(e)) } }
  const create = async () => { try { await api.post('/housekeeping/tasks', f); toast.success('Task assigned'); setF(null); reload() } catch (e) { toast.error(errMsg(e)) } }
  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-2 p-3 border-b border-ink-100">
        <Segmented value={status} onChange={v => { setStatus(v); setPage(1) }} options={[{ value: 'open', label: 'Open' }, { value: 'done', label: 'Done' }, { value: 'verified', label: 'Verified' }, { value: 'all', label: 'All' }]} />
        <button className={`chip ${mine ? 'chip-active' : ''}`} onClick={() => setMine(m => !m)}>My tasks</button>
        <div className="flex-1" />
        <button className="btn-primary btn-sm" onClick={() => setF({ room_id: '', task_type: 'cleaning', priority: 'normal', assigned_to: '', notes: '' })}><Icon name="plus" size={14} />New task</button>
      </div>
      <DataTable loading={loading} rows={data || []} columns={[
        { key: 'room_no', label: 'Room', render: t => <b className="text-lg">{t.room_no}</b> },
        { key: 'task', label: 'Task', render: t => <div><p className="font-semibold">{titleCase(t.task_type)} {t.priority === 'high' && <Badge tone="red">Urgent</Badge>}</p>{t.notes && <p className="text-xs text-ink-500">{t.notes}</p>}</div> },
        { key: 'staff_name', label: 'Assigned to', render: t => (
          <select className="input input-sm w-36" value={t.assigned_to || ''} onChange={e => move(t, t.status, { assigned_to: e.target.value || null })} disabled={!['pending', 'in_progress'].includes(t.status)}>
            <option value="">Unassigned</option>{staff?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        ) },
        { key: 'time', label: 'Timing', render: t => <span className="text-xs text-ink-500">{t.status === 'pending' ? `created ${ago(t.created_at)}` : t.status === 'in_progress' ? `started ${time(t.started_at)}` : `done ${dateTime(t.completed_at)}`}{t.verified_by_name && ` · ✓ ${t.verified_by_name}`}</span> },
        { key: 'status', label: 'Status', render: t => <StatusBadge status={t.status} map={TASK_ST} /> },
        { key: '_a', label: '', align: 'right', render: t => (
          <div className="flex justify-end gap-1">
            {t.status === 'pending' && <button className="btn-secondary btn-xs" onClick={() => move(t, 'in_progress')}>Start</button>}
            {t.status === 'in_progress' && <button className="btn-success btn-xs" onClick={() => move(t, 'done')}>Done</button>}
            {t.status === 'done' && can('housekeeping') && <button className="btn-dark btn-xs" onClick={() => move(t, 'verified')}>Inspect ✓</button>}
          </div>
        ) },
      ]} empty={<EmptyState compact icon="broom" title="No tasks here" />} />
      <Pagination meta={meta} onPage={setPage} />
      <Modal open={!!f} onClose={() => setF(null)} size="sm" title="Assign housekeeping task" footer={<><button className="btn-secondary" onClick={() => setF(null)}>Cancel</button><button className="btn-primary" onClick={create}>Assign</button></>}>
        {f && <div className="space-y-4">
          <Field label="Room" required><select className="input" value={f.room_id} onChange={e => setF({ ...f, room_id: e.target.value })}><option value="">Choose…</option>{rooms?.map(r => <option key={r.id} value={r.id}>{r.room_no} · {r.room_type}</option>)}</select></Field>
          <Field label="Task"><Segmented size="sm" value={f.task_type} onChange={v => setF({ ...f, task_type: v })} options={TYPES.map(([value, label]) => ({ value, label }))} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Priority"><select className="input" value={f.priority} onChange={e => setF({ ...f, priority: e.target.value })}><option value="normal">Normal</option><option value="high">Urgent</option><option value="low">Low</option></select></Field>
            <Field label="Assign to"><select className="input" value={f.assigned_to} onChange={e => setF({ ...f, assigned_to: e.target.value })}><option value="">Anyone</option>{staff?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          </div>
          <Field label="Notes"><input className="input" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  )
}

function Maintenance() {
  const { data: rooms } = useFetch('/rooms')
  const { data: staff } = useFetch('/staff/lookup')
  const [res, setRes] = useState(null)
  const [k, setK] = useState(0)
  const resolve = async () => { try { await api.post(`/maintenance/${res.id}/status`, res); toast.success('Updated'); setRes(null); setK(x => x + 1) } catch (e) { toast.error(errMsg(e)) } }
  const MST = { open: ['red', 'Open'], in_progress: ['amber', 'In progress'], resolved: ['green', 'Resolved'] }
  return (
    <>
      <CrudPage key={k} title="Maintenance requests" subtitle="Repairs and issues. Tick 'take room out of service' to stop it being sold until fixed." endpoint="/maintenance" singular="Request" perm="housekeeping" canDelete={false}
        filters={[{ name: 'status', label: 'Status', options: Object.entries(MST).map(([v, [, l]]) => ({ value: v, label: l })) }]}
        rowActions={m => [
          { label: 'Mark in progress', icon: 'wrench', hidden: m.status !== 'open', onClick: async () => { await api.post(`/maintenance/${m.id}/status`, { status: 'in_progress' }); setK(x => x + 1) } },
          { label: 'Mark resolved', icon: 'check', hidden: m.status === 'resolved', onClick: () => setRes({ id: m.id, status: 'resolved', resolution: '', cost: '', add_expense: true }) },
        ]}
        columns={[
          { key: 'title', label: 'Issue', render: m => <div><p className="font-semibold">{m.title} {m.priority === 'high' && <Badge tone="red">Urgent</Badge>}</p>{m.description && <p className="text-xs text-ink-500">{m.description}</p>}</div> },
          { key: 'room_no', label: 'Room', render: m => m.room_no ? <span><b>{m.room_no}</b>{+m.block_room ? <Badge tone="gray" className="ml-1">Out of service</Badge> : null}</span> : <span className="text-ink-400">Common area</span> },
          { key: 'assigned_name', label: 'Assigned', render: m => m.assigned_name || '—' },
          { key: 'created_at', label: 'Reported', render: m => <span className="text-xs">{date(m.created_at)} · {m.reported_by_name}</span> },
          { key: 'status', label: 'Status', render: m => <div><StatusBadge status={m.status} map={MST} />{m.resolution && <p className="text-[11px] text-ink-500 mt-1">{m.resolution}{+m.cost ? ` · ₹${m.cost}` : ''}</p>}</div> },
        ]}
        fields={[
          { name: 'title', label: 'What is the problem?', required: true, span: 2 },
          { name: 'room_id', label: 'Room', type: 'select', options: (rooms || []).map(r => ({ value: r.id, label: `${r.room_no} · ${r.room_type}` })), placeholder: 'Common area / none' },
          { name: 'priority', label: 'Priority', type: 'select', noEmpty: true, default: 'normal', options: [{ value: 'normal', label: 'Normal' }, { value: 'high', label: 'Urgent' }, { value: 'low', label: 'Low' }] },
          { name: 'assigned_to', label: 'Assign to', type: 'select', options: (staff || []).map(s => ({ value: s.id, label: s.name })) },
          { name: 'block_room', label: 'Take room out of service until fixed', type: 'toggle', default: 0 },
          { name: 'description', label: 'Details', type: 'textarea' },
        ]} />
      <Modal open={!!res} onClose={() => setRes(null)} size="sm" title="Resolve request" footer={<><button className="btn-secondary" onClick={() => setRes(null)}>Cancel</button><button className="btn-success" onClick={resolve}>Mark resolved</button></>}>
        {res && <div className="space-y-4">
          <Field label="What was done?"><input className="input" value={res.resolution} onChange={e => setRes({ ...res, resolution: e.target.value })} /></Field>
          <Field label="Repair cost (₹)"><input type="number" className="input" value={res.cost} onChange={e => setRes({ ...res, cost: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={res.add_expense} onChange={e => setRes({ ...res, add_expense: e.target.checked })} />Add the cost to expenses</label>
        </div>}
      </Modal>
    </>
  )
}

function Linen() {
  const { data: sum, reload } = useFetch('/linen/summary')
  return (
    <div className="space-y-5">
      <div className="card">
        <div className="card-header"><h3 className="card-title">Linen position</h3><span className="text-xs text-ink-500">Purchased − damaged; at laundry = sent − received</span></div>
        <DataTable rows={sum || []} rowKey="item" dense columns={[
          { key: 'item', label: 'Item', render: r => <b>{r.item}</b> }, { key: 'purchased', label: 'Purchased', align: 'right' },
          { key: 'damaged', label: 'Damaged', align: 'right', render: r => <span className="text-red-600">{r.damaged}</span> },
          { key: 'at_laundry', label: 'At laundry now', align: 'right', render: r => <b className={r.at_laundry ? 'text-amber-700' : ''}>{r.at_laundry}</b> },
          { key: 'in_hand', label: 'In hand', align: 'right', render: r => <b>{Math.max(0, +r.purchased - +r.damaged - r.at_laundry)}</b> },
        ]} />
      </div>
      <CrudPage title="Linen & laundry log" endpoint="/linen" singular="Linen entry" perm="housekeeping" dateRange onSaved={reload}
        filters={[{ name: 'direction', label: 'Type', options: [['sent', 'Sent to laundry'], ['received', 'Received back'], ['damaged', 'Damaged'], ['purchased', 'Purchased']].map(([value, label]) => ({ value, label })) }]}
        columns={[
          { key: 'log_date', label: 'Date', render: l => date(l.log_date) }, { key: 'item', label: 'Item', render: l => <b>{l.item}</b> },
          { key: 'direction', label: 'Type', render: l => <Badge tone={l.direction === 'damaged' ? 'red' : l.direction === 'received' ? 'green' : l.direction === 'sent' ? 'amber' : 'blue'}>{titleCase(l.direction)}</Badge> },
          { key: 'qty', label: 'Qty', align: 'right' }, { key: 'vendor', label: 'Vendor', render: l => l.vendor || '—' }, { key: 'note', label: 'Note', render: l => <span className="text-xs">{l.note || ''}{l.room_no && ` · Room ${l.room_no}`}</span> },
        ]}
        fields={[
          { name: 'item', label: 'Item', required: true, placeholder: 'Bedsheet, Bath towel…' }, { name: 'qty', label: 'Quantity', type: 'number', required: true },
          { name: 'direction', label: 'Type', type: 'select', noEmpty: true, default: 'sent', options: [['sent', 'Sent to laundry'], ['received', 'Received back'], ['damaged', 'Damaged / discarded'], ['purchased', 'New purchase']].map(([value, label]) => ({ value, label })) },
          { name: 'log_date', label: 'Date', type: 'date', default: today(), required: true }, { name: 'vendor', label: 'Laundry / vendor' }, { name: 'note', label: 'Note' },
        ]} />
    </div>
  )
}

export default function Housekeeping() {
  const { user } = useAuth()
  const [tab, setTab] = useState(user?.role === 'housekeeping' ? 'tasks' : 'board')
  return (
    <div>
      <PageHeader title="Housekeeping" subtitle="Room cleaning status, task assignment, inspections, maintenance and linen" />
      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ key: 'board', label: 'Room status', icon: 'layers' }, { key: 'tasks', label: 'Tasks', icon: 'checkCircle' }, { key: 'maint', label: 'Maintenance', icon: 'wrench' }, { key: 'linen', label: 'Linen & laundry', icon: 'shirt' }]} />
      {tab === 'board' && <Board />}
      {tab === 'tasks' && <Tasks />}
      {tab === 'maint' && <Maintenance />}
      {tab === 'linen' && <Linen />}
    </div>
  )
}
