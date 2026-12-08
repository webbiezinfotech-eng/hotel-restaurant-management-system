import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch } from '../core/hooks'
import { useAuth } from '../core/auth'
import { money, minutesSince, time, dateTime, today, titleCase, date as fdate } from '../core/format'
import { PageHeader, Tabs, Modal, Icon, Badge, Loading, Field, EmptyState, StatusBadge, DataTable, RowActions, confirm } from '../ui'
import SettleModal from '../app/SettleModal'
import { printKot } from '../app/printing'
import { loadAppSettings } from '../core/hooks'

const ST = {
  available: { card: 'bg-white border-ink-200 hover:border-ink-400', dot: 'bg-emerald-500', label: 'Free' },
  occupied: { card: 'bg-brand-600 border-brand-600 text-white hover:bg-brand-700', dot: 'bg-white', label: 'Occupied' },
  reserved: { card: 'bg-sky-50 border-sky-300 hover:border-sky-500', dot: 'bg-sky-500', label: 'Reserved' },
  cleaning: { card: 'bg-amber-50 border-amber-300 hover:border-amber-500', dot: 'bg-amber-500', label: 'Cleaning' },
  blocked: { card: 'bg-ink-100 border-ink-200 text-ink-400', dot: 'bg-ink-400', label: 'Blocked' },
}
const RES = { booked: ['blue', 'Booked'], seated: ['green', 'Seated'], completed: ['gray', 'Completed'], cancelled: ['red', 'Cancelled'], no_show: ['amber', 'No-show'] }

function Floor() {
  const nav = useNavigate()
  const { can } = useAuth()
  const { data, loading, reload } = useFetch('/floor', null, { interval: 15000 })
  const [sel, setSel] = useState(null)
  const [move, setMove] = useState(null)
  const [settle, setSettle] = useState(null)
  const [area, setArea] = useState('all')

  if (loading && !data) return <Loading />
  const tables = (data?.tables || []).filter(t => area === 'all' || t.area === area)
  const byArea = tables.reduce((a, t) => { (a[t.area] = a[t.area] || []).push(t); return a }, {})
  const counts = (data?.tables || []).reduce((a, t) => { a[t.status] = (a[t.status] || 0) + 1; return a }, {})

  const act = async (fn, msg) => { try { const r = await fn(); toast.success(r.data.message || msg); setSel(null); setMove(null); reload() } catch (e) { toast.error(errMsg(e)) } }
  const openBill = async t => { try { const r = await api.get(`/orders/${t.order.id}`); setSel(null); setSettle(r.data.data) } catch (e) { toast.error(errMsg(e)) } }
  const reprintKot = async t => { const r = await api.get(`/orders/${t.order.id}`); const o = r.data.data; printKot(o, o.kots[o.kots.length - 1], await loadAppSettings()) }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button onClick={() => setArea('all')} className={`chip ${area === 'all' ? 'chip-active' : ''}`}>All areas</button>
        {data?.areas.map(a => <button key={a} onClick={() => setArea(a)} className={`chip ${area === a ? 'chip-active' : ''}`}>{a}</button>)}
        <div className="flex-1" />
        <div className="flex flex-wrap gap-3 text-xs text-ink-600">
          {Object.entries(ST).map(([k, v]) => <span key={k} className="inline-flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${v.dot === 'bg-white' ? 'bg-brand-600' : v.dot}`} />{v.label} {counts[k] || 0}</span>)}
        </div>
      </div>
      {Object.entries(byArea).map(([a, ts]) => (
        <div key={a} className="mb-6">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-400 mb-2">{a}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
            {ts.map(t => {
              const s = ST[t.status] || ST.available
              const mins = t.order ? minutesSince(t.order.created_at) : 0
              return (
                <button key={t.id} onClick={() => setSel(t)} className={`relative text-left rounded-xl border-2 p-3.5 min-h-[118px] flex flex-col transition ${s.card}`}>
                  <div className="flex items-start justify-between">
                    <span className="text-xl font-extrabold tracking-tight">{t.name}</span>
                    <span className={`text-[11px] font-semibold ${t.order ? 'text-white/80' : 'text-ink-500'}`}><Icon name="users" size={12} className="inline -mt-0.5" /> {t.order ? `${t.order.guests}/` : ''}{t.capacity}</span>
                  </div>
                  {t.order ? (
                    <div className="mt-auto">
                      <p className="text-lg font-extrabold">{money(t.order.subtotal).replace('.00', '')}</p>
                      <p className="text-[11px] text-white/80">{t.order.item_count} items · {mins} min · {t.order.waiter_name || 'QR'}</p>
                      {t.order.pending_kots > 0 && <span className="absolute top-2 right-2 badge bg-amber-400 text-amber-950 pulse-ring">QR</span>}
                      {t.order.status === 'ready' && <span className="absolute -top-2 left-3 badge bg-emerald-500 text-white">Food ready</span>}
                    </div>
                  ) : (
                    <div className="mt-auto">
                      <p className="text-xs font-semibold">{s.label}</p>
                      {t.reservation && <p className="text-[11px] text-sky-700 truncate">{time(t.reservation.reserved_for)} · {t.reservation.name}</p>}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      {!tables.length && <div className="card"><EmptyState icon="table" title="No tables yet" message="Add tables from the Manage tables tab." /></div>}

      <Modal open={!!sel} onClose={() => setSel(null)} size="sm" title={sel ? `Table ${sel.name}` : ''} subtitle={sel ? `${sel.area} · ${sel.capacity} seats · ${ST[sel.status]?.label}` : ''}>
        {sel && (sel.order ? (
          <div className="space-y-2">
            <div className="rounded-xl bg-ink-50 p-4 mb-3">
              <p className="text-xs text-ink-500">{sel.order.order_no} · started {time(sel.order.created_at)} · {sel.order.guests} guests</p>
              <p className="text-2xl font-extrabold mt-1">{money(sel.order.subtotal)}</p>
              <p className="text-xs text-ink-500">{sel.order.item_count} items · <StatusBadge status={sel.order.status} /></p>
            </div>
            {can('pos') && <button className="btn-secondary w-full justify-start" onClick={() => nav(`/pos?order=${sel.order.id}&from=tables`)}><Icon name="plus" size={16} />Add items / view order</button>}
            {can('billing') && <button className="btn-primary w-full justify-start" onClick={() => openBill(sel)}><Icon name="receipt" size={16} />Bill & settle</button>}
            <button className="btn-secondary w-full justify-start" onClick={() => reprintKot(sel)}><Icon name="printer" size={16} />Reprint last KOT</button>
            <button className="btn-secondary w-full justify-start" onClick={() => setMove({ kind: 'transfer', from: sel })}><Icon name="swap" size={16} />Move to another table</button>
            <button className="btn-secondary w-full justify-start" onClick={() => setMove({ kind: 'merge', from: sel })}><Icon name="merge" size={16} />Merge with another table</button>
          </div>
        ) : (
          <div className="space-y-2">
            {can('pos') && <button className="btn-primary w-full justify-start" onClick={() => nav(`/pos?table=${sel.id}&from=tables`)}><Icon name="plus" size={16} />New order on this table</button>}
            {sel.status !== 'available' && sel.status !== 'reserved' && <button className="btn-secondary w-full justify-start" onClick={() => act(() => api.post(`/tables/${sel.id}/status`, { status: 'available' }))}><Icon name="check" size={16} />Mark free</button>}
            {sel.status !== 'cleaning' && <button className="btn-secondary w-full justify-start" onClick={() => act(() => api.post(`/tables/${sel.id}/status`, { status: 'cleaning' }))}><Icon name="broom" size={16} />Mark for cleaning</button>}
            {sel.status !== 'blocked' && <button className="btn-secondary w-full justify-start" onClick={() => act(() => api.post(`/tables/${sel.id}/status`, { status: 'blocked' }))}><Icon name="ban" size={16} />Block table</button>}
            {sel.reservation && <p className="text-xs text-sky-700 pt-2">Reserved: {sel.reservation.name}, {sel.reservation.party_size} guests at {time(sel.reservation.reserved_for)}</p>}
          </div>
        ))}
      </Modal>

      <Modal open={!!move} onClose={() => setMove(null)} size="md" title={move?.kind === 'merge' ? `Merge table ${move?.from.name} into…` : `Move order from ${move?.from.name} to…`}>
        {move && (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {data.tables.filter(t => t.id !== move.from.id && (move.kind === 'merge' ? !!t.order : !t.order)).map(t => (
              <button key={t.id} className="h-16 rounded-xl border-2 border-ink-200 hover:border-brand-500 font-bold"
                onClick={() => act(() => move.kind === 'merge'
                  ? api.post('/floor/merge', { from_table_id: move.from.id, into_table_id: t.id })
                  : api.post('/floor/transfer', { order_id: move.from.order.id, to_table_id: t.id }))}>
                {t.name}<span className="block text-[10px] font-medium text-ink-500">{t.order ? money(t.order.subtotal) : `${t.capacity} seats`}</span>
              </button>
            ))}
          </div>
        )}
      </Modal>
      <SettleModal order={settle} open={!!settle} onClose={() => setSettle(null)} onDone={() => { setSettle(null); reload() }} />
    </div>
  )
}

function Reservations() {
  const nav = useNavigate()
  const [d, setD] = useState(today())
  const { data, loading, reload } = useFetch('/reservations', { from: d, to: d, all: 1 })
  const { data: tables } = useFetch('/tables', { all: 1 })
  const [f, setF] = useState(null)
  const save = async () => {
    try {
      const body = { ...f, table_id: f.table_id || null }
      const r = f.id ? await api.put(`/reservations/${f.id}`, body) : await api.post('/reservations', body)
      toast.success(r.data.message); setF(null); reload()
    } catch (e) { toast.error(errMsg(e)) }
  }
  const setStatus = async (r, status) => { try { await api.put(`/reservations/${r.id}`, { status }); reload(); if (status === 'seated' && r.table_id) nav(`/pos?table=${r.table_id}`) } catch (e) { toast.error(errMsg(e)) } }
  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-2 p-3 border-b border-ink-100">
        <input type="date" className="input w-auto" value={d} onChange={e => setD(e.target.value)} />
        <span className="text-sm text-ink-500">{fdate(d)} · {data?.length || 0} reservations</span>
        <div className="flex-1" />
        <button className="btn-primary" onClick={() => setF({ name: '', phone: '', party_size: 2, reserved_for: `${d}T20:00`, table_id: '', note: '', advance_amount: '' })}><Icon name="plus" size={16} />New reservation</button>
      </div>
      <DataTable loading={loading} rows={data || []} columns={[
        { key: 'reserved_for', label: 'Time', render: r => <b>{time(r.reserved_for)}</b> },
        { key: 'name', label: 'Guest', render: r => <div><p className="font-semibold">{r.name}</p><p className="text-xs text-ink-500">{r.phone}</p></div> },
        { key: 'party_size', label: 'Guests', render: r => r.party_size },
        { key: 'table_name', label: 'Table', render: r => r.table_name || <span className="text-ink-400">Not assigned</span> },
        { key: 'note', label: 'Note', render: r => <span className="text-xs text-ink-600">{r.note || '—'}</span> },
        { key: 'status', label: 'Status', render: r => <StatusBadge status={r.status} map={RES} /> },
        { key: '_a', label: '', align: 'right', render: r => <RowActions items={[
          { label: 'Seat guests & open order', icon: 'logIn', onClick: () => setStatus(r, 'seated'), hidden: r.status !== 'booked' },
          { label: 'Edit', icon: 'edit', onClick: () => setF({ ...r, reserved_for: r.reserved_for.slice(0, 16).replace(' ', 'T'), table_id: r.table_id || '' }) },
          { label: 'Mark no-show', icon: 'ban', onClick: () => setStatus(r, 'no_show'), hidden: r.status !== 'booked' },
          { label: 'Cancel reservation', icon: 'x', danger: true, onClick: () => setStatus(r, 'cancelled'), hidden: r.status !== 'booked' },
        ]} /> },
      ]} empty={<EmptyState compact icon="calendar" title="No reservations on this day" />} />
      <Modal open={!!f} onClose={() => setF(null)} title={f?.id ? 'Edit reservation' : 'New reservation'}
        footer={<><button className="btn-secondary" onClick={() => setF(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
        {f && <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Guest name" required><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" value={f.phone || ''} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="Date & time" required><input type="datetime-local" className="input" value={f.reserved_for} onChange={e => setF({ ...f, reserved_for: e.target.value })} /></Field>
          <Field label="Number of guests"><input type="number" min="1" className="input" value={f.party_size} onChange={e => setF({ ...f, party_size: e.target.value })} /></Field>
          <Field label="Table"><select className="input" value={f.table_id} onChange={e => setF({ ...f, table_id: e.target.value })}><option value="">Assign later</option>{tables?.map(t => <option key={t.id} value={t.id}>{t.name} · {t.area} · {t.capacity} seats</option>)}</select></Field>
          <Field label="Advance paid (₹)"><input type="number" className="input" value={f.advance_amount || ''} onChange={e => setF({ ...f, advance_amount: e.target.value })} /></Field>
          <Field label="Note / occasion" className="sm:col-span-2"><input className="input" value={f.note || ''} onChange={e => setF({ ...f, note: e.target.value })} placeholder="Birthday, window seat…" /></Field>
        </div>}
      </Modal>
    </div>
  )
}

function Manage() {
  const { data, loading, reload } = useFetch('/tables', { all: 1 })
  const [f, setF] = useState(null)
  const save = async () => {
    try { const r = f.id ? await api.put(`/tables/${f.id}`, f) : await api.post('/tables', f); toast.success(r.data.message); setF(null); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const del = async t => {
    if (!(await confirm({ title: `Remove table ${t.name}?`, danger: true, confirmText: 'Remove' }))) return
    try { await api.delete(`/tables/${t.id}`); toast.success('Table removed'); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const areas = useMemo(() => [...new Set((data || []).map(t => t.area))], [data])
  return (
    <div className="card">
      <div className="flex justify-between items-center p-3 border-b border-ink-100">
        <p className="text-sm text-ink-500">{data?.length || 0} tables · seating {(data || []).reduce((a, t) => a + +t.capacity, 0)} guests</p>
        <button className="btn-primary" onClick={() => setF({ name: '', area: areas[0] || 'Main Hall', capacity: 4, sort_order: (data?.length || 0) + 1 })}><Icon name="plus" size={16} />Add table</button>
      </div>
      <DataTable loading={loading} rows={data || []} columns={[
        { key: 'name', label: 'Table', render: t => <b>{t.name}</b> },
        { key: 'area', label: 'Area / section' },
        { key: 'capacity', label: 'Seats' },
        { key: 'sort_order', label: 'Order' },
        { key: '_a', label: '', align: 'right', render: t => <RowActions items={[{ label: 'Edit', icon: 'edit', onClick: () => setF(t) }, { label: 'Remove', icon: 'trash', danger: true, onClick: () => del(t) }]} /> },
      ]} />
      <Modal open={!!f} onClose={() => setF(null)} size="sm" title={f?.id ? `Edit table ${f.name}` : 'Add table'}
        footer={<><button className="btn-secondary" onClick={() => setF(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
        {f && <div className="space-y-4">
          <Field label="Table name / number" required><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="T9" /></Field>
          <Field label="Area / section" hint="e.g. Main Hall, Terrace, AC Room"><input className="input" list="areas" value={f.area} onChange={e => setF({ ...f, area: e.target.value })} /><datalist id="areas">{areas.map(a => <option key={a} value={a} />)}</datalist></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Seats"><input type="number" min="1" className="input" value={f.capacity} onChange={e => setF({ ...f, capacity: e.target.value })} /></Field>
            <Field label="Display order"><input type="number" className="input" value={f.sort_order} onChange={e => setF({ ...f, sort_order: e.target.value })} /></Field>
          </div>
        </div>}
      </Modal>
    </div>
  )
}

export default function Tables() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'floor'
  const { can } = useAuth()
  return (
    <div>
      <PageHeader title="Tables" subtitle="Live floor status, reservations and table setup" />
      <Tabs value={tab} onChange={t => setParams({ tab: t })} className="mb-5" tabs={[
        { key: 'floor', label: 'Floor view', icon: 'table' }, { key: 'reservations', label: 'Reservations', icon: 'calendar' },
        ...(can('tables') ? [{ key: 'manage', label: 'Manage tables', icon: 'settings' }] : []),
      ]} />
      {tab === 'floor' && <Floor />}
      {tab === 'reservations' && <Reservations />}
      {tab === 'manage' && <Manage />}
    </div>
  )
}
