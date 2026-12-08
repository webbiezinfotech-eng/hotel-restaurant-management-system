import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch } from '../core/hooks'
import { useAuth } from '../core/auth'
import { APP } from '../app/product'
import { today, thisMonth, time, titleCase } from '../core/format'
import { PageHeader, Tabs, Avatar, Icon, Loading, Badge, Modal, Field, confirm, EmptyState } from '../ui'

const ST = [
  { k: 'present', l: 'P', c: 'bg-emerald-600 text-white', soft: 'bg-emerald-50 text-emerald-700' },
  { k: 'half_day', l: 'H', c: 'bg-amber-500 text-white', soft: 'bg-amber-50 text-amber-700' },
  { k: 'absent', l: 'A', c: 'bg-red-600 text-white', soft: 'bg-red-50 text-red-700' },
  { k: 'leave', l: 'L', c: 'bg-sky-600 text-white', soft: 'bg-sky-50 text-sky-700' },
  { k: 'off', l: 'O', c: 'bg-ink-500 text-white', soft: 'bg-ink-100 text-ink-600' },
]
const stOf = k => ST.find(s => s.k === k)

function Daily() {
  const [d, setD] = useState(today())
  const { data, loading, reload } = useFetch('/attendance', { date: d })
  const [rows, setRows] = useState([])
  const [dirty, setDirty] = useState(false)
  useEffect(() => { if (data) { setRows(data.rows.map(r => ({ ...r, check_in: r.check_in?.slice(0, 5) || '', check_out: r.check_out?.slice(0, 5) || '' }))); setDirty(false) } }, [data])

  const upd = (uid, patch) => { setRows(rs => rs.map(r => (r.user_id === uid ? { ...r, ...patch } : r))); setDirty(true) }
  const markAll = st => { setRows(rs => rs.map(r => ({ ...r, status: r.status || st }))); setDirty(true) }
  const save = async () => {
    const records = rows.filter(r => r.status).map(r => ({ user_id: r.user_id, status: r.status, check_in: r.check_in, check_out: r.check_out, note: r.note }))
    if (!records.length) { toast.error('Mark at least one staff member'); return }
    try { const r = await api.post('/attendance', { date: d, records }); toast.success(r.data.message); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const sum = rows.reduce((a, r) => { a[r.status || 'unmarked'] = (a[r.status || 'unmarked'] || 0) + 1; return a }, {})

  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-3 p-3 border-b border-ink-100">
        <input type="date" className="input w-auto" value={d} max={today()} onChange={e => setD(e.target.value)} />
        <div className="flex flex-wrap gap-1.5 text-xs">
          {ST.map(s => <span key={s.k} className={`badge ${s.soft}`}>{titleCase(s.k)}: {sum[s.k] || 0}</span>)}
          <span className="badge bg-white border border-dashed border-ink-300 text-ink-500">Unmarked: {sum.unmarked || 0}</span>
        </div>
        <div className="flex-1" />
        <button className="btn-secondary btn-sm" onClick={() => markAll('present')}>Mark rest present</button>
        <button className="btn-primary btn-sm" disabled={!dirty} onClick={save}><Icon name="check" size={14} />Save attendance</button>
      </div>
      {loading && !rows.length ? <Loading /> : !rows.length ? <EmptyState title="No active staff" /> : (
        <div className="divide-y divide-ink-100">
          {rows.map(r => (
            <div key={r.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar name={r.name} />
              <div className="min-w-[160px] flex-1">
                <p className="font-semibold text-sm text-ink-900">{r.name}</p>
                <p className="text-xs text-ink-500">{r.designation || APP.roleLabel(r.role)}{r.shift_name && ` · ${r.shift_name} ${time(r.start_time)}–${time(r.end_time)}`}</p>
              </div>
              <div className="flex gap-1">
                {ST.map(s => (
                  <button key={s.k} title={titleCase(s.k)} onClick={() => upd(r.user_id, { status: s.k })}
                    className={`w-8 h-8 rounded-lg text-xs font-bold transition ${r.status === s.k ? s.c : 'bg-ink-50 text-ink-500 hover:bg-ink-100'}`}>{s.l}</button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <input type="time" className="input input-sm w-[104px]" value={r.check_in} onChange={e => upd(r.user_id, { check_in: e.target.value })} title="In" />
                <span className="text-ink-300">–</span>
                <input type="time" className="input input-sm w-[104px]" value={r.check_out} onChange={e => upd(r.user_id, { check_out: e.target.value })} title="Out" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Monthly() {
  const [m, setM] = useState(thisMonth())
  const { data, loading } = useFetch('/attendance/month', { month: m })
  if (loading || !data) return <div className="card"><Loading /></div>
  const days = Array.from({ length: data.days_in_month }, (_, i) => i + 1)
  return (
    <div className="card">
      <div className="flex items-center gap-3 p-3 border-b border-ink-100">
        <input type="month" className="input w-auto" value={m} onChange={e => setM(e.target.value)} />
        <div className="flex gap-1.5 text-[11px]">{ST.map(s => <span key={s.k} className={`badge ${s.soft}`}>{s.l} = {titleCase(s.k)}</span>)}</div>
      </div>
      <div className="overflow-x-auto">
        <table className="text-xs">
          <thead><tr>
            <th className="sticky left-0 bg-white text-left px-3 py-2 font-bold text-ink-500 min-w-[160px]">Staff</th>
            {days.map(d => <th key={d} className="w-7 text-center py-2 font-semibold text-ink-400">{d}</th>)}
            {['P', 'H', 'A', 'L'].map(h => <th key={h} className="px-2 text-center font-bold text-ink-500">{h}</th>)}
          </tr></thead>
          <tbody>
            {data.staff.map(s => (
              <tr key={s.id} className="border-t border-ink-100">
                <td className="sticky left-0 bg-white px-3 py-2 font-semibold text-ink-800 whitespace-nowrap">{s.name}</td>
                {days.map(d => {
                  const st = stOf(s.days?.[d])
                  return <td key={d} className="p-0.5 text-center"><span className={`inline-flex w-6 h-6 items-center justify-center rounded ${st ? st.soft : 'text-ink-200'} font-bold`}>{st ? st.l : '·'}</span></td>
                })}
                <td className="text-center font-bold text-emerald-700">{s.counts?.present || 0}</td>
                <td className="text-center font-bold text-amber-700">{s.counts?.half_day || 0}</td>
                <td className="text-center font-bold text-red-700">{s.counts?.absent || 0}</td>
                <td className="text-center font-bold text-sky-700">{s.counts?.leave || 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Shifts() {
  const { can } = useAuth()
  const { data, loading, reload } = useFetch('/shifts', { all: 1 })
  const [f, setF] = useState(null)
  const save = async () => {
    try { const r = f.id ? await api.put(`/shifts/${f.id}`, f) : await api.post('/shifts', f); toast.success(r.data.message); setF(null); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const del = async s => {
    if (!(await confirm({ title: 'Delete shift?', message: `Staff on "${s.name}" will have no fixed shift.`, danger: true, confirmText: 'Delete' }))) return
    try { await api.delete(`/shifts/${s.id}`); toast.success('Shift deleted'); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  return (
    <div>
      <div className="flex justify-end mb-3">{can('staff') && <button className="btn-primary" onClick={() => setF({ name: '', start_time: '09:00', end_time: '17:00', is_active: 1 })}><Icon name="plus" size={16} />Add shift</button>}</div>
      {loading ? <Loading /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data?.map(s => (
            <div key={s.id} className="card-pad">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-bold text-ink-900">{s.name}</p>
                  <p className="text-2xl font-extrabold tracking-tight mt-2">{time(s.start_time)} <span className="text-ink-300">–</span> {time(s.end_time)}</p>
                </div>
                <span className="w-9 h-9 rounded-lg bg-ink-100 flex items-center justify-center text-ink-600"><Icon name="clock" size={17} /></span>
              </div>
              <div className="flex items-center justify-between mt-4">
                <Badge>{s.staff_count} staff</Badge>
                {can('staff') && <div className="flex gap-1"><button className="btn-ghost btn-xs" onClick={() => setF({ ...s, start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5) })}>Edit</button><button className="btn-ghost btn-xs text-red-600" onClick={() => del(s)}>Delete</button></div>}
              </div>
            </div>
          ))}
          {!data?.length && <div className="card sm:col-span-3"><EmptyState icon="clock" title="No shifts yet" message="Create shifts like Morning, Evening, Night and assign them to staff." /></div>}
        </div>
      )}
      <Modal open={!!f} onClose={() => setF(null)} title={f?.id ? 'Edit shift' : 'New shift'} size="sm"
        footer={<><button className="btn-secondary" onClick={() => setF(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
        {f && <div className="space-y-4">
          <Field label="Shift name" required><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Morning" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Starts"><input type="time" className="input" value={f.start_time} onChange={e => setF({ ...f, start_time: e.target.value })} /></Field>
            <Field label="Ends"><input type="time" className="input" value={f.end_time} onChange={e => setF({ ...f, end_time: e.target.value })} /></Field>
          </div>
        </div>}
      </Modal>
    </div>
  )
}

export default function Attendance() {
  const [tab, setTab] = useState('daily')
  return (
    <div>
      <PageHeader title="Attendance & shifts" subtitle="Mark daily attendance, view the monthly register and manage shift timings" />
      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ key: 'daily', label: 'Daily attendance', icon: 'userCheck' }, { key: 'monthly', label: 'Monthly register', icon: 'calendar' }, { key: 'shifts', label: 'Shifts', icon: 'clock' }]} />
      {tab === 'daily' && <Daily />}
      {tab === 'monthly' && <Monthly />}
      {tab === 'shifts' && <Shifts />}
    </div>
  )
}
