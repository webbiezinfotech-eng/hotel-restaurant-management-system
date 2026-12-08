import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { useBrand } from '../core/brand'
import { money, money0, qty, dateTime, date, titleCase, today } from '../core/format'
import { exportExcel } from '../core/exporter'
import { PageHeader, Tabs, StatCard, DataTable, Pagination, SearchBox, Badge, Modal, Field, Icon, Segmented, RowActions, InfoBanner, EmptyState, DateRange } from '../ui'
import { FormFields } from '../ui/CrudPage'

const UNITS = ['kg', 'g', 'l', 'ml', 'pcs', 'dozen', 'pack', 'box'].map(u => ({ value: u, label: u }))
const MOVE = { purchase: ['green', 'Purchase'], in: ['green', 'Stock in'], out: ['gray', 'Stock out'], wastage: ['red', 'Wastage'], consumption: ['blue', 'Used in sales'], adjust: ['amber', 'Count adjustment'], return: ['violet', 'Returned'] }

function StockList({ onChanged }) {
  const brand = useBrand()
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [cat, setCat] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const { data, loading, reload } = useFetch('/ingredients', { q: dq, category: cat })
  const { data: sups } = useFetch('/suppliers', { all: 1 })
  const [adj, setAdj] = useState(null)
  const [form, setForm] = useState(null)
  const cats = [...new Set((data || []).map(i => i.category).filter(Boolean))]
  const rows = (data || []).filter(i => !lowOnly || i.is_low)

  const saveAdj = async () => { try { const r = await api.post(`/ingredients/${adj.item.id}/adjust`, adj); toast.success(r.data.message); setAdj(null); reload(); onChanged() } catch (e) { toast.error(errMsg(e)) } }
  const saveForm = async () => {
    try { const r = form.id ? await api.put(`/ingredients/${form.id}`, form) : await api.post('/ingredients', form); toast.success(r.data.message); setForm(null); reload(); onChanged() } catch (e) { toast.error(errMsg(e)) }
  }
  const remove = async i => { try { await api.delete(`/ingredients/${i.id}`); toast.success('Removed'); reload() } catch (e) { toast.error(errMsg(e)) } }

  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-2 p-3 border-b border-ink-100">
        <SearchBox value={q} onChange={setQ} className="w-full sm:w-56" />
        <select className="input w-auto" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{cats.map(c => <option key={c}>{c}</option>)}</select>
        <button className={`chip ${lowOnly ? 'chip-active' : ''}`} onClick={() => setLowOnly(v => !v)}><Icon name="alert" size={13} className="mr-1" />Low stock only</button>
        <div className="flex-1" />
        <button className="btn-secondary btn-sm" onClick={() => exportExcel({ title: 'Stock', business: brand.business_name, rows: data || [], columns: [{ key: 'name', label: 'Item' }, { key: 'category', label: 'Category' }, { key: 'current_stock', label: 'Stock', number: true }, { key: 'unit', label: 'Unit' }, { key: 'min_stock', label: 'Min', number: true }, { key: 'cost_per_unit', label: 'Cost/unit', money: true }, { key: 'stock_value', label: 'Value', money: true }] })}><Icon name="download" size={14} />Excel</button>
        <button className="btn-primary btn-sm" onClick={() => setForm({ name: '', category: '', unit: 'kg', min_stock: '', cost_per_unit: '', supplier_id: '', shelf_life_days: 0 })}><Icon name="plus" size={14} />Add stock item</button>
      </div>
      <DataTable loading={loading} rows={rows} rowClass={i => (i.is_low ? 'bg-red-50/40' : '')} columns={[
        { key: 'name', label: 'Item', render: i => <div><p className="font-semibold text-ink-900">{i.name}</p><p className="text-xs text-ink-500">{i.category || '—'}{i.supplier_name && ` · ${i.supplier_name}`}</p></div> },
        { key: 'current_stock', label: 'In stock', align: 'right', render: i => <span className={`font-bold ${i.is_low ? 'text-red-600' : 'text-ink-900'}`}>{qty(i.current_stock)} <span className="text-xs font-medium text-ink-500">{i.unit}</span></span> },
        { key: 'level', label: 'Level', render: i => { const p = Math.min(100, (+i.current_stock / Math.max(+i.min_stock * 2, 0.001)) * 100); return <div className="w-24 h-1.5 rounded-full bg-ink-100"><div className={`h-full rounded-full ${i.is_low ? 'bg-red-500' : p < 70 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${p}%` }} /></div> } },
        { key: 'min_stock', label: 'Min level', align: 'right', render: i => `${qty(i.min_stock)} ${i.unit}` },
        { key: 'cost_per_unit', label: 'Cost / unit', align: 'right', render: i => money(i.cost_per_unit) },
        { key: 'stock_value', label: 'Value', align: 'right', render: i => money0(i.stock_value) },
        { key: 'status', label: '', render: i => i.is_low ? <Badge tone="red" dot>Reorder</Badge> : <Badge tone="green" dot>OK</Badge> },
        { key: '_a', label: '', align: 'right', render: i => (
          <div className="flex justify-end gap-1">
            <button className="btn-secondary btn-xs" onClick={() => setAdj({ item: i, type: 'in', qty: '', reason: '' })}>Adjust</button>
            <RowActions items={[{ label: 'Record wastage', icon: 'trash', onClick: () => setAdj({ item: i, type: 'wastage', qty: '', reason: '' }) }, { label: 'Physical count', icon: 'check', onClick: () => setAdj({ item: i, type: 'count', qty: i.current_stock, reason: 'Stock count' }) }, { label: 'Edit item', icon: 'edit', onClick: () => setForm({ ...i, supplier_id: i.supplier_id || '' }) }, { label: 'Remove', icon: 'x', danger: true, onClick: () => remove(i) }]} />
          </div>
        ) },
      ]} />
      <Modal open={!!adj} onClose={() => setAdj(null)} size="sm" title={adj ? `${adj.item.name}` : ''} subtitle={adj ? `Current stock: ${qty(adj.item.current_stock)} ${adj.item.unit}` : ''}
        footer={<><button className="btn-secondary" onClick={() => setAdj(null)}>Cancel</button><button className="btn-primary" onClick={saveAdj}>Save</button></>}>
        {adj && <div className="space-y-4">
          <Segmented value={adj.type} onChange={v => setAdj({ ...adj, type: v, qty: v === 'count' ? adj.item.current_stock : '' })} options={[{ value: 'in', label: 'Stock in' }, { value: 'out', label: 'Stock out' }, { value: 'wastage', label: 'Wastage' }, { value: 'count', label: 'Count' }]} />
          <Field label={adj.type === 'count' ? `Actual stock counted (${adj.item.unit})` : `Quantity (${adj.item.unit})`}><input type="number" step="0.001" autoFocus className="input" value={adj.qty} onChange={e => setAdj({ ...adj, qty: e.target.value })} /></Field>
          <Field label={adj.type === 'wastage' ? 'Reason (required)' : 'Reason / note'}><input className="input" value={adj.reason} onChange={e => setAdj({ ...adj, reason: e.target.value })} placeholder={adj.type === 'wastage' ? 'Spoiled, expired, burnt…' : ''} /></Field>
          {adj.type === 'wastage' && +adj.qty > 0 && <p className="text-xs text-red-600">Loss: {money(+adj.qty * +adj.item.cost_per_unit)}</p>}
        </div>}
      </Modal>
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit stock item' : 'New stock item'}
        footer={<><button className="btn-secondary" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" onClick={saveForm}>Save</button></>}>
        {form && <FormFields values={form} onChange={setForm} fields={[
          { name: 'name', label: 'Name', required: true }, { name: 'category', label: 'Category', placeholder: 'Dairy, Vegetables…' },
          { name: 'unit', label: 'Unit', type: 'select', options: UNITS, noEmpty: true }, { name: 'min_stock', label: 'Minimum level (reorder point)', type: 'number' },
          { name: 'cost_per_unit', label: 'Cost per unit (₹)', type: 'money' }, { name: 'supplier_id', label: 'Usual supplier', type: 'select', options: (sups || []).map(s => ({ value: s.id, label: s.name })) },
          { name: 'shelf_life_days', label: 'Shelf life (days)', type: 'number', hint: 'Used to suggest expiry on purchases' },
        ]} />}
      </Modal>
    </div>
  )
}

function Movements() {
  const [type, setType] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const [page, setPage] = useState(1)
  const { data, meta, loading } = useFetch('/stock-movements', { type, page, ...(range.from ? range : {}) })
  return (
    <div className="card">
      <div className="flex flex-wrap gap-2 p-3 border-b border-ink-100 items-center">
        <select className="input w-auto" value={type} onChange={e => { setType(e.target.value); setPage(1) }}><option value="">All movements</option>{Object.entries(MOVE).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select>
        <DateRange from={range.from} to={range.to} onChange={r => { setRange(r); setPage(1) }} compact />
        {type === 'wastage' && <span className="ml-auto text-sm">Wastage value: <b className="text-red-600">{money(meta?.wastage_value)}</b></span>}
      </div>
      <DataTable loading={loading} rows={data || []} dense columns={[
        { key: 'created_at', label: 'When', render: m => <span className="text-xs">{dateTime(m.created_at)}</span> },
        { key: 'name', label: 'Item', render: m => <b>{m.name}</b> },
        { key: 'type', label: 'Type', render: m => { const [t, l] = MOVE[m.type] || ['gray', titleCase(m.type)]; return <Badge tone={t}>{l}</Badge> } },
        { key: 'qty', label: 'Qty', align: 'right', render: m => <span className={+m.qty < 0 ? 'text-red-600 font-semibold' : 'text-emerald-700 font-semibold'}>{+m.qty > 0 ? '+' : ''}{qty(m.qty)} {m.unit}</span> },
        { key: 'balance_after', label: 'Balance', align: 'right', render: m => `${qty(m.balance_after)} ${m.unit}` },
        { key: 'reason', label: 'Reason', render: m => <span className="text-xs text-ink-600">{m.reason}</span> },
        { key: 'user_name', label: 'By', render: m => <span className="text-xs">{m.user_name || 'System'}</span> },
      ]} />
      <Pagination meta={meta} onPage={setPage} />
    </div>
  )
}

function Alerts() {
  const { data } = useFetch('/inventory/alerts', { days: 7 })
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <div className="card">
        <div className="card-header"><h3 className="card-title">Low stock — reorder now</h3><Badge tone="red">{data?.low_stock?.length || 0}</Badge></div>
        {data?.low_stock?.length ? <div className="divide-y divide-ink-100">{data.low_stock.map(i => (
          <div key={i.id} className="flex items-center gap-3 px-5 py-3"><div className="flex-1"><p className="font-semibold text-sm">{i.name}</p><p className="text-xs text-ink-500">{i.supplier_name ? `${i.supplier_name} · ${i.supplier_phone || ''}` : 'No supplier set'}</p></div>
            <div className="text-right"><p className="text-sm font-bold text-red-600">{qty(i.current_stock)} {i.unit}</p><p className="text-[11px] text-ink-400">min {qty(i.min_stock)}</p></div></div>
        ))}</div> : <EmptyState compact icon="checkCircle" title="All stock levels are healthy" />}
      </div>
      <div className="card">
        <div className="card-header"><h3 className="card-title">Expiring within 7 days</h3><Badge tone="amber">{data?.expiring?.length || 0}</Badge></div>
        {data?.expiring?.length ? <div className="divide-y divide-ink-100">{data.expiring.map(i => (
          <div key={i.id} className="flex items-center gap-3 px-5 py-3"><div className="flex-1"><p className="font-semibold text-sm">{i.name}</p><p className="text-xs text-ink-500">Batch {i.purchase_no} · bought {date(i.purchase_date)} · {qty(i.qty)} {i.unit}</p></div>
            <Badge tone={i.expiry_date < today() ? 'red' : 'amber'}>{i.expiry_date < today() ? 'Expired' : 'Expires'} {date(i.expiry_date)}</Badge></div>
        ))}</div> : <EmptyState compact icon="calendar" title="Nothing expiring soon" />}
      </div>
    </div>
  )
}

export default function Stock() {
  const [tab, setTab] = useState('stock')
  const { data: s, reload } = useFetch('/inventory/summary')
  return (
    <div>
      <PageHeader title="Stock & raw materials" subtitle="Live stock levels. Purchases add stock; billed dishes deduct their recipe automatically." />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-5">
        <StatCard label="Stock value" value={money0(s?.value)} icon="box" tone="brand" />
        <StatCard label="Items low on stock" value={s?.low ?? '—'} icon="alert" tone="red" onClick={() => setTab('alerts')} />
        <StatCard label="Expiring this week" value={s?.expiring ?? '—'} icon="calendar" tone="amber" onClick={() => setTab('alerts')} />
        <StatCard label="Wastage this month" value={money0(s?.wastage_month)} icon="trash" />
        <StatCard label="Supplier dues" value={money0(s?.supplier_due)} icon="truck" tone="violet" />
      </div>
      {s?.low > 0 && tab === 'stock' && <div className="mb-4"><InfoBanner tone="red" icon="alert" action={<button className="btn-secondary btn-sm" onClick={() => setTab('alerts')}>See list</button>}>{s.low} item(s) are below their minimum level.</InfoBanner></div>}
      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ key: 'stock', label: 'Stock items', icon: 'box' }, { key: 'alerts', label: 'Alerts', icon: 'bell' }, { key: 'moves', label: 'Stock ledger', icon: 'history' }]} />
      {tab === 'stock' && <StockList onChanged={reload} />}
      {tab === 'alerts' && <Alerts />}
      {tab === 'moves' && <Movements />}
    </div>
  )
}
