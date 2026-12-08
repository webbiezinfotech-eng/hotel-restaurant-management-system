import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { APP } from '../app/product'
import { money, date, dateTime, titleCase, monthLabel } from '../core/format'
import { PageHeader, DataTable, Modal, Badge, Avatar, SearchBox, Icon, Tabs, Field, RowActions, StatusBadge, KeyVal, Loading } from '../ui'

const blank = { name: '', username: '', password: '', role: '', phone: '', email: '', address: '', designation: '', shift_id: '', salary_type: 'monthly', base_salary: '', joining_date: '', emergency_contact: '', id_proof: '', is_active: 1, permissions: [] }

export function StaffForm({ open, onClose, initial, onSaved }) {
  const { data: meta } = useFetch('/auth/meta')
  const { data: shifts } = useFetch('/shifts', { all: 1 })
  const [f, setF] = useState(blank)
  const [tab, setTab] = useState('profile')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTab('profile')
    setF(initial ? { ...blank, ...initial, password: '', shift_id: initial.shift_id || '', base_salary: initial.base_salary || '' } : { ...blank, role: meta?.roles?.[1]?.key || '' })
  }, [open, initial, meta])

  const roleDefaults = key => meta?.roles?.find(r => r.key === key)?.permissions || []
  const setRole = role => setF(p => ({ ...p, role, permissions: roleDefaults(role) }))
  const togglePerm = k => setF(p => ({ ...p, permissions: p.permissions.includes(k) ? p.permissions.filter(x => x !== k) : [...p.permissions, k] }))

  const save = async () => {
    setBusy(true)
    try {
      const body = { ...f, shift_id: f.shift_id || null, base_salary: f.base_salary || 0 }
      if (!body.password) delete body.password
      const r = initial?.id ? await api.put(`/staff/${initial.id}`, body) : await api.post('/staff', body)
      toast.success(r.data.message); onSaved?.(); onClose()
    } catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }

  const s = (k, v) => setF(p => ({ ...p, [k]: v }))
  return (
    <Modal open={open} onClose={onClose} size="lg" title={initial?.id ? `Edit ${initial.name}` : 'Add staff member'}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <Tabs value={tab} onChange={setTab} className="-mt-2 mb-4" tabs={[{ key: 'profile', label: 'Profile' }, { key: 'login', label: 'Login & role' }, { key: 'pay', label: 'Shift & salary' }]} />
      {tab === 'profile' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Full name" required><input className="input" value={f.name} onChange={e => s('name', e.target.value)} /></Field>
          <Field label="Designation"><input className="input" value={f.designation || ''} onChange={e => s('designation', e.target.value)} placeholder="e.g. Senior Waiter" /></Field>
          <Field label="Phone"><input className="input" value={f.phone || ''} onChange={e => s('phone', e.target.value)} /></Field>
          <Field label="Email"><input className="input" value={f.email || ''} onChange={e => s('email', e.target.value)} /></Field>
          <Field label="Joining date"><input type="date" className="input" value={f.joining_date || ''} onChange={e => s('joining_date', e.target.value)} /></Field>
          <Field label="ID proof (type & number)"><input className="input" value={f.id_proof || ''} onChange={e => s('id_proof', e.target.value)} placeholder="Aadhaar XXXX-1234" /></Field>
          <Field label="Emergency contact" className="sm:col-span-2"><input className="input" value={f.emergency_contact || ''} onChange={e => s('emergency_contact', e.target.value)} placeholder="Name & phone" /></Field>
          <Field label="Address" className="sm:col-span-2"><textarea className="input" rows={2} value={f.address || ''} onChange={e => s('address', e.target.value)} /></Field>
        </div>
      )}
      {tab === 'login' && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Username" required hint="Used to sign in. Lowercase, no spaces."><input className="input" value={f.username} onChange={e => s('username', e.target.value.toLowerCase().replace(/\s/g, ''))} /></Field>
            <Field label={initial?.id ? 'New password' : 'Password'} required={!initial?.id} hint={initial?.id ? 'Leave blank to keep the current password' : 'Min 6 characters'}>
              <input className="input" type="text" value={f.password} onChange={e => s('password', e.target.value)} />
            </Field>
            <Field label="Role" required>
              <select className="input" value={f.role} onChange={e => setRole(e.target.value)}>
                {meta?.roles?.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </Field>
            <Field label="Status">
              <select className="input" value={f.is_active ? '1' : '0'} onChange={e => s('is_active', +e.target.value)}>
                <option value="1">Active — can sign in</option><option value="0">Inactive — login blocked</option>
              </select>
            </Field>
          </div>
          <div>
            <p className="label">Module permissions {f.role === 'admin' && <span className="font-normal text-ink-400">— administrator has full access</span>}</p>
            <div className="grid sm:grid-cols-2 gap-2">
              {meta?.permissions?.map(p => (
                <label key={p.key} className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-sm cursor-pointer ${f.role === 'admin' || f.permissions.includes(p.key) ? 'border-brand-300 bg-brand-50/60' : 'border-ink-200'}`}>
                  <input type="checkbox" className="accent-[rgb(var(--brand-600))]" disabled={f.role === 'admin'} checked={f.role === 'admin' || f.permissions.includes(p.key)} onChange={() => togglePerm(p.key)} />
                  <span className="font-medium text-ink-800">{p.label}</span>
                </label>
              ))}
            </div>
            <p className="hint mt-2">Choosing a role pre-fills its usual modules; you can then tick or untick any module.</p>
          </div>
        </div>
      )}
      {tab === 'pay' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Shift">
            <select className="input" value={f.shift_id || ''} onChange={e => s('shift_id', e.target.value)}>
              <option value="">No fixed shift</option>
              {shifts?.map(x => <option key={x.id} value={x.id}>{x.name} ({x.start_time?.slice(0, 5)}–{x.end_time?.slice(0, 5)})</option>)}
            </select>
          </Field>
          <Field label="Salary type">
            <select className="input" value={f.salary_type} onChange={e => s('salary_type', e.target.value)}>
              <option value="monthly">Monthly fixed</option><option value="daily">Daily wage</option>
            </select>
          </Field>
          <Field label={f.salary_type === 'daily' ? 'Wage per day' : 'Monthly salary'} hint="Used to prepare the payroll sheet">
            <input type="number" className="input" value={f.base_salary} onChange={e => s('base_salary', e.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  )
}

function StaffDetail({ id, onClose, onEdit }) {
  const { data: u, loading } = useFetch(id ? `/staff/${id}` : null)
  return (
    <Modal open={!!id} onClose={onClose} side size="md" title="Staff profile">
      {loading || !u ? <Loading /> : (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar name={u.name} size={52} />
            <div className="flex-1">
              <p className="text-lg font-bold">{u.name}</p>
              <p className="text-sm text-ink-500">{u.designation || APP.roleLabel(u.role)} · @{u.username}</p>
            </div>
            <button className="btn-secondary btn-sm" onClick={() => onEdit(u)}><Icon name="edit" size={14} />Edit</button>
          </div>
          <div className="card p-4 divide-y divide-ink-100">
            <KeyVal k="Role" v={APP.roleLabel(u.role)} />
            <KeyVal k="Phone" v={u.phone || '—'} />
            <KeyVal k="Shift" v={u.shift_name || '—'} />
            <KeyVal k="Salary" v={u.base_salary > 0 ? `${money(u.base_salary)} / ${u.salary_type === 'daily' ? 'day' : 'month'}` : '—'} />
            <KeyVal k="Joined" v={date(u.joining_date)} />
            <KeyVal k="Last login" v={dateTime(u.last_login_at)} />
          </div>
          <div>
            <p className="label">This month's attendance</p>
            <div className="flex flex-wrap gap-2">
              {u.attendance_month?.length ? u.attendance_month.map(a => <Badge key={a.status} tone={a.status === 'present' ? 'green' : a.status === 'absent' ? 'red' : 'amber'}>{titleCase(a.status)}: {a.c}</Badge>) : <span className="text-xs text-ink-400">Not marked yet</span>}
            </div>
          </div>
          <div>
            <p className="label">Salary history</p>
            {u.salaries?.length ? u.salaries.map(s => (
              <div key={s.id} className="flex justify-between text-sm py-1.5 border-b border-ink-100">
                <span>{monthLabel(s.month)}</span><span className="font-semibold">{money(s.net_amount)} <StatusBadge status={s.status} map={{ paid: ['green', 'Paid'], pending: ['amber', 'Pending'] }} /></span>
              </div>
            )) : <p className="text-xs text-ink-400">No salary records</p>}
          </div>
          <div>
            <p className="label">Recent activity</p>
            {u.recent_activity?.map((a, i) => (
              <div key={i} className="text-xs py-1.5 border-b border-ink-100 flex justify-between gap-3">
                <span className="text-ink-700">{titleCase(a.action)} {a.entity && <span className="text-ink-400">· {a.entity}</span>} {a.details && <span className="text-ink-500">— {a.details}</span>}</span>
                <span className="text-ink-400 shrink-0">{dateTime(a.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}

export default function Staff() {
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [role, setRole] = useState('')
  const { data, loading, reload } = useFetch('/staff', { q: dq, role })
  const [edit, setEdit] = useState(null)
  const [view, setView] = useState(null)
  const active = useMemo(() => (data || []).filter(u => u.is_active).length, [data])

  const toggle = async u => {
    try { const r = await api.put(`/staff/${u.id}`, { is_active: u.is_active ? 0 : 1 }); toast.success(r.data.message); reload() } catch (e) { toast.error(errMsg(e)) }
  }

  return (
    <div>
      <PageHeader title="Staff" subtitle={`${active} active · ${(data || []).length} total`} actions={<button className="btn-primary" onClick={() => setEdit({})}><Icon name="plus" size={16} />Add staff</button>} />
      <div className="card">
        <div className="flex flex-wrap gap-2 p-3 border-b border-ink-100">
          <SearchBox value={q} onChange={setQ} className="w-full sm:w-64" placeholder="Search name, username, phone" />
          <select className="input w-auto" value={role} onChange={e => setRole(e.target.value)}>
            <option value="">All roles</option>
            {Object.keys(APP.roles).map(k => <option key={k} value={k}>{APP.roleLabel(k)}</option>)}
          </select>
        </div>
        <DataTable loading={loading} rows={data || []} onRowClick={u => setView(u.id)} columns={[
          { key: 'name', label: 'Name', render: u => <div className="flex items-center gap-3"><Avatar name={u.name} /><div><p className="font-semibold text-ink-900">{u.name}</p><p className="text-xs text-ink-500">@{u.username}</p></div></div> },
          { key: 'role', label: 'Role', render: u => <div><Badge tone={u.role === 'admin' ? 'dark' : 'gray'}>{APP.roleLabel(u.role)}</Badge>{u.designation && <p className="text-xs text-ink-500 mt-1">{u.designation}</p>}</div> },
          { key: 'phone', label: 'Phone', render: u => u.phone || '—' },
          { key: 'shift_name', label: 'Shift', render: u => u.shift_name || '—' },
          { key: 'base_salary', label: 'Salary', align: 'right', render: u => u.base_salary > 0 ? <>{money(u.base_salary)}<span className="text-xs text-ink-400">/{u.salary_type === 'daily' ? 'day' : 'mo'}</span></> : '—' },
          { key: 'perm', label: 'Access', render: u => <span className="text-xs text-ink-500">{u.role === 'admin' ? 'Full access' : `${u.permissions.length} modules`}</span> },
          { key: 'is_active', label: 'Status', render: u => <Badge tone={u.is_active ? 'green' : 'gray'} dot>{u.is_active ? 'Active' : 'Inactive'}</Badge> },
          { key: '_a', label: '', align: 'right', render: u => <RowActions items={[
            { label: 'Edit / permissions', icon: 'edit', onClick: () => setEdit(u) },
            { label: u.is_active ? 'Deactivate login' : 'Activate login', icon: u.is_active ? 'ban' : 'check', onClick: () => toggle(u), danger: !!u.is_active },
          ]} /> },
        ]} />
      </div>
      <StaffForm open={!!edit} initial={edit?.id ? edit : null} onClose={() => setEdit(null)} onSaved={reload} />
      <StaffDetail id={view} onClose={() => setView(null)} onEdit={u => { setView(null); setEdit(u) }} />
    </div>
  )
}
