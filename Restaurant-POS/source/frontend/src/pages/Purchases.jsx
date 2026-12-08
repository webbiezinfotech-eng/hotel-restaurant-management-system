import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { useBrand } from '../core/brand'
import { money, date, today, addDays, qty, titleCase } from '../core/format'
import { exportExcel } from '../core/exporter'
import { PageHeader, DataTable, Pagination, SearchBox, DateRange, StatusBadge, Modal, Field, Icon, KeyVal, Loading, StatCard } from '../ui'

const PST = { paid: ['green', 'Paid'], partial: ['amber', 'Partly paid'], unpaid: ['red', 'Unpaid'] }

function NewPurchase({ open, onClose, onSaved }) {
  const { data: sups } = useFetch(open ? '/suppliers' : null, { all: 1 })
  const { data: ings } = useFetch(open ? '/ingredients' : null, { all: 1 })
  const [f, setF] = useState(null)
  useEffect(() => {
    setF(open ? { supplier_id: '', purchase_date: today(), invoice_no: '', tax_amount: '', paid_amount: '', payment_mode: 'cash', note: '', items: [{ ingredient_id: '', qty: '', rate: '', expiry_date: '' }] } : null)
  }, [open])
  if (!f) return null
  const sub = f.items.reduce((a, l) => a + (+l.qty || 0) * (+l.rate || 0), 0)
  const total = sub + (+f.tax_amount || 0)
  const setLine = (i, patch) => setF(p => ({ ...p, items: p.items.map((l, j) => (j === i ? { ...l, ...patch } : l)) }))
  const pickIng = (i, id) => {
    const g = ings?.find(x => String(x.id) === String(id))
    setLine(i, { ingredient_id: id, rate: g ? g.cost_per_unit : '', expiry_date: g && +g.shelf_life_days ? addDays(f.purchase_date, +g.shelf_life_days) : '' })
  }
  const save = async () => {
    try { const r = await api.post('/purchases', f); toast.success(`Purchase ${r.data.data.purchase_no} saved — stock updated`); onSaved(); onClose() } catch (e) { toast.error(errMsg(e)) }
  }
  return (
    <Modal open={open} onClose={onClose} size="xl" title="New purchase (stock in)"
      footer={<><span className="mr-auto text-sm">Total <b className="text-lg">{money(total)}</b></span><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save purchase</button></>}>
      <div className="grid sm:grid-cols-4 gap-3 mb-5">
        <Field label="Supplier" required className="sm:col-span-2"><select className="input" value={f.supplier_id} onChange={e => setF({ ...f, supplier_id: e.target.value })}><option value="">Choose…</option>{sups?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Date"><input type="date" className="input" value={f.purchase_date} onChange={e => setF({ ...f, purchase_date: e.target.value })} /></Field>
        <Field label="Supplier bill no."><input className="input" value={f.invoice_no} onChange={e => setF({ ...f, invoice_no: e.target.value })} /></Field>
      </div>
      <div className="rounded-xl border border-ink-200 overflow-hidden">
        <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1.2fr_36px] gap-2 bg-ink-50 px-3 py-2 text-[11px] font-bold uppercase text-ink-500"><span>Item</span><span>Qty</span><span>Rate</span><span className="text-right">Amount</span><span>Expiry</span><span /></div>
        {f.items.map((l, i) => {
          const g = ings?.find(x => String(x.id) === String(l.ingredient_id))
          return (
            <div key={i} className="grid grid-cols-[2fr_1fr_1fr_1fr_1.2fr_36px] gap-2 px-3 py-2 border-t border-ink-100 items-center">
              <select className="input input-sm" value={l.ingredient_id} onChange={e => pickIng(i, e.target.value)}><option value="">Choose item…</option>{ings?.map(x => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}</select>
              <div className="relative"><input type="number" step="0.001" className="input input-sm pr-9" value={l.qty} onChange={e => setLine(i, { qty: e.target.value })} /><span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-ink-400">{g?.unit}</span></div>
              <input type="number" className="input input-sm" value={l.rate} onChange={e => setLine(i, { rate: e.target.value })} />
              <span className="text-right text-sm font-semibold">{money((+l.qty || 0) * (+l.rate || 0))}</span>
              <input type="date" className="input input-sm" value={l.expiry_date} onChange={e => setLine(i, { expiry_date: e.target.value })} />
              <button className="text-ink-400 hover:text-red-600" onClick={() => setF(p => ({ ...p, items: p.items.filter((_, j) => j !== i) }))}><Icon name="x" size={15} /></button>
            </div>
          )
        })}
        <div className="px-3 py-2 border-t border-ink-100"><button className="btn-ghost btn-sm" onClick={() => setF(p => ({ ...p, items: [...p.items, { ingredient_id: '', qty: '', rate: '', expiry_date: '' }] }))}><Icon name="plus" size={14} />Add line</button></div>
      </div>
      <div className="grid sm:grid-cols-4 gap-3 mt-5">
        <Field label="Tax on bill (₹)"><input type="number" className="input" value={f.tax_amount} onChange={e => setF({ ...f, tax_amount: e.target.value })} /></Field>
        <Field label="Paid now (₹)" hint="Leave 0 if on credit"><input type="number" className="input" value={f.paid_amount} onChange={e => setF({ ...f, paid_amount: e.target.value })} /></Field>
        <Field label="Paid via"><select className="input" value={f.payment_mode} onChange={e => setF({ ...f, payment_mode: e.target.value })}>{['cash', 'upi', 'bank', 'card'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select></Field>
        <div className="flex items-end pb-1 gap-2"><button className="btn-secondary btn-sm" onClick={() => setF({ ...f, paid_amount: total.toFixed(2) })}>Paid in full</button></div>
      </div>
    </Modal>
  )
}

function PurchaseDrawer({ id, onClose, onChanged }) {
  const { data: p, loading, reload } = useFetch(id ? `/purchases/${id}` : null)
  const [pay, setPay] = useState(null)
  const doPay = async () => { try { await api.post(`/purchases/${id}/pay`, pay); toast.success('Payment recorded'); setPay(null); reload(); onChanged() } catch (e) { toast.error(errMsg(e)) } }
  return (
    <Modal open={!!id} onClose={onClose} side size="md" title={p ? p.purchase_no : 'Purchase'} subtitle={p ? `${p.supplier_name} · ${date(p.purchase_date)}` : ''}
      footer={p && +p.due_amount > 0 && <button className="btn-success" onClick={() => setPay({ amount: p.due_amount, payment_mode: 'upi', paid_on: today() })}>Pay supplier {money(p.due_amount)}</button>}>
      {loading || !p ? <Loading /> : (
        <div className="space-y-5">
          <StatusBadge status={p.payment_status} map={PST} />
          <div className="card divide-y divide-ink-100">{p.items.map(i => (
            <div key={i.id} className="flex justify-between px-4 py-2 text-sm"><span>{i.name} <span className="text-ink-500">· {qty(i.qty)} {i.unit} × {money(i.rate)}</span>{i.expiry_date && <span className="block text-[11px] text-ink-400">Expiry {date(i.expiry_date)}</span>}</span><b>{money(i.amount)}</b></div>
          ))}</div>
          <div><KeyVal k="Subtotal" v={money(p.subtotal)} /><KeyVal k="Tax" v={money(p.tax_amount)} /><KeyVal k="Total" v={money(p.total)} strong /><KeyVal k="Paid" v={money(p.paid_amount)} /><KeyVal k="Balance" v={<span className={+p.due_amount ? 'text-red-600' : ''}>{money(p.due_amount)}</span>} strong /></div>
          <div><p className="label">Payments</p>{p.payments.map(x => <div key={x.id} className="flex justify-between text-sm py-1.5 border-b border-ink-100"><span>{date(x.paid_on)} · {titleCase(x.payment_mode)}</span><b>{money(x.amount)}</b></div>)}{!p.payments.length && <p className="text-xs text-ink-400">Nothing paid yet</p>}</div>
          {p.invoice_no && <p className="text-xs text-ink-500">Supplier bill: {p.invoice_no} · entered by {p.created_by_name}</p>}
        </div>
      )}
      <Modal open={!!pay} onClose={() => setPay(null)} size="sm" title="Pay supplier" footer={<><button className="btn-secondary" onClick={() => setPay(null)}>Cancel</button><button className="btn-success" onClick={doPay}>Save</button></>}>
        {pay && <div className="space-y-4">
          <Field label="Amount"><input type="number" className="input" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} /></Field>
          <Field label="Mode"><select className="input" value={pay.payment_mode} onChange={e => setPay({ ...pay, payment_mode: e.target.value })}>{['cash', 'upi', 'bank', 'card'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select></Field>
          <Field label="Date"><input type="date" className="input" value={pay.paid_on} onChange={e => setPay({ ...pay, paid_on: e.target.value })} /></Field>
          <p className="text-xs text-ink-500">This payment is also added to Expenses → Raw Material Purchase.</p>
        </div>}
      </Modal>
    </Modal>
  )
}

export default function Purchases() {
  const brand = useBrand()
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [st, setSt] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const [page, setPage] = useState(1)
  const { data, meta, loading, reload } = useFetch('/purchases', { q: dq, payment_status: st, page, ...(range.from ? range : {}) })
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState(null)
  return (
    <div>
      <PageHeader title="Purchases" subtitle="Record supplier bills — stock goes up automatically and payments are tracked"
        actions={<>
          <button className="btn-secondary" onClick={() => exportExcel({ title: 'Purchases', business: brand.business_name, rows: data || [], columns: [{ key: 'purchase_no', label: 'No.' }, { key: 'purchase_date', label: 'Date' }, { key: 'supplier_name', label: 'Supplier' }, { key: 'invoice_no', label: 'Bill no.' }, { key: 'total', label: 'Total', money: true }, { key: 'paid_amount', label: 'Paid', money: true }, { key: 'due_amount', label: 'Due', money: true }] })}><Icon name="download" size={16} />Excel</button>
          <button className="btn-primary" onClick={() => setCreating(true)}><Icon name="plus" size={16} />New purchase</button>
        </>} />
      <div className="grid sm:grid-cols-2 gap-4 mb-5">
        <StatCard label="Purchases in view" value={money(meta?.summary?.total)} icon="truck" tone="brand" />
        <StatCard label="Unpaid to suppliers" value={money(meta?.summary?.due)} icon="alert" tone="red" onClick={() => setSt('unpaid')} />
      </div>
      <div className="card">
        <div className="flex flex-wrap gap-2 p-3 border-b border-ink-100">
          <SearchBox value={q} onChange={v => { setQ(v); setPage(1) }} className="w-full sm:w-56" />
          <select className="input w-auto" value={st} onChange={e => { setSt(e.target.value); setPage(1) }}><option value="">All</option>{Object.entries(PST).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select>
          <DateRange from={range.from} to={range.to} onChange={r => { setRange(r); setPage(1) }} compact />
        </div>
        <DataTable loading={loading} rows={data || []} onRowClick={p => setOpen(p.id)} columns={[
          { key: 'purchase_no', label: 'Purchase', render: p => <div><p className="font-semibold">{p.purchase_no}</p><p className="text-xs text-ink-500">{date(p.purchase_date)}</p></div> },
          { key: 'supplier_name', label: 'Supplier', render: p => <div><p>{p.supplier_name}</p>{p.invoice_no && <p className="text-xs text-ink-500">Bill {p.invoice_no}</p>}</div> },
          { key: 'item_count', label: 'Items' },
          { key: 'total', label: 'Total', align: 'right', render: p => <b>{money(p.total)}</b> },
          { key: 'due_amount', label: 'Due', align: 'right', render: p => +p.due_amount ? <span className="text-red-600 font-semibold">{money(p.due_amount)}</span> : '—' },
          { key: 'payment_status', label: 'Status', render: p => <StatusBadge status={p.payment_status} map={PST} /> },
        ]} />
        <Pagination meta={meta} onPage={setPage} />
      </div>
      <NewPurchase open={creating} onClose={() => setCreating(false)} onSaved={reload} />
      <PurchaseDrawer id={open} onClose={() => setOpen(null)} onChanged={reload} />
    </div>
  )
}
