import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { money, date, today } from '../core/format'
import { PageHeader, Tabs, DataTable, Pagination, SearchBox, StatusBadge, StatCard, Modal, Field, Icon, Badge } from '../ui'
import CrudPage from '../ui/CrudPage'

const VST = { paid: ['green', 'Paid'], partial: ['amber', 'Partly paid'], unpaid: ['red', 'Unpaid'] }

function Bills() {
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const { data, meta, loading, reload } = useFetch('/vendor-bills', { q: dq, status, page })
  const { data: vendors } = useFetch('/vendors', { all: 1 })
  const { data: cats } = useFetch('/expense-categories', { all: 1 })
  const [f, setF] = useState(null)
  const [pay, setPay] = useState(null)
  const save = async () => { try { await api.post('/vendor-bills', f); toast.success('Bill saved'); setF(null); reload() } catch (e) { toast.error(errMsg(e)) } }
  const doPay = async () => { try { const r = await api.post(`/vendor-bills/${pay.id}/pay`, pay); toast.success(r.data.message); setPay(null); reload() } catch (e) { toast.error(errMsg(e)) } }
  const s = meta?.summary || {}
  return (
    <>
      <div className="grid sm:grid-cols-3 gap-4 mb-5">
        <StatCard label="Bills in view" value={money(s.amount)} icon="receipt" tone="brand" />
        <StatCard label="Unpaid" value={money(s.due)} icon="alert" tone="amber" onClick={() => setStatus('unpaid')} />
        <StatCard label="Overdue" value={money(s.overdue)} icon="clock" tone="red" />
      </div>
      <div className="card">
        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-ink-100">
          <SearchBox value={q} onChange={v => { setQ(v); setPage(1) }} className="w-full sm:w-56" />
          <select className="input w-auto" value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}><option value="">All bills</option>{Object.entries(VST).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select>
          <div className="flex-1" />
          <button className="btn-primary btn-sm" onClick={() => setF({ vendor_id: '', bill_no: '', bill_date: today(), due_date: '', category_id: '', description: '', amount: '', paid_amount: '', mode: 'bank' })}><Icon name="plus" size={14} />Add vendor bill</button>
        </div>
        <DataTable loading={loading} rows={data || []} columns={[
          { key: 'bill_date', label: 'Date', render: b => <div><p>{date(b.bill_date)}</p>{b.due_date && <p className={`text-[11px] ${+b.due_amount > 0 && b.due_date < today() ? 'text-red-600 font-semibold' : 'text-ink-500'}`}>due {date(b.due_date)}</p>}</div> },
          { key: 'vendor_name', label: 'Vendor', render: b => <div><p className="font-semibold">{b.vendor_name}</p><p className="text-xs text-ink-500">{b.description}{b.bill_no && ` · ${b.bill_no}`}</p></div> },
          { key: 'category_name', label: 'Category', render: b => b.category_name ? <Badge>{b.category_name}</Badge> : '—' },
          { key: 'amount', label: 'Amount', align: 'right', render: b => money(b.amount) },
          { key: 'due_amount', label: 'Due', align: 'right', render: b => +b.due_amount ? <b className="text-red-600">{money(b.due_amount)}</b> : '—' },
          { key: 'status', label: 'Status', render: b => <StatusBadge status={b.status} map={VST} /> },
          { key: '_a', label: '', align: 'right', render: b => +b.due_amount > 0 && <button className="btn-success btn-xs" onClick={() => setPay({ id: b.id, amount: b.due_amount, mode: 'bank', paid_on: today(), name: b.vendor_name })}>Pay</button> },
        ]} />
        <Pagination meta={meta} onPage={setPage} />
      </div>
      <Modal open={!!f} onClose={() => setF(null)} title="Vendor bill" footer={<><button className="btn-secondary" onClick={() => setF(null)}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
        {f && <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Vendor" required><select className="input" value={f.vendor_id} onChange={e => setF({ ...f, vendor_id: e.target.value })}><option value="">Choose…</option>{vendors?.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
          <Field label="Expense category"><select className="input" value={f.category_id} onChange={e => setF({ ...f, category_id: e.target.value })}><option value="">Miscellaneous</option>{cats?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Bill no."><input className="input" value={f.bill_no} onChange={e => setF({ ...f, bill_no: e.target.value })} /></Field>
          <Field label="Amount (₹)" required><input type="number" className="input" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Bill date"><input type="date" className="input" value={f.bill_date} onChange={e => setF({ ...f, bill_date: e.target.value })} /></Field>
          <Field label="Due date"><input type="date" className="input" value={f.due_date} onChange={e => setF({ ...f, due_date: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><input className="input" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} placeholder="Electricity bill — November" /></Field>
          <Field label="Paid now (₹)"><input type="number" className="input" value={f.paid_amount} onChange={e => setF({ ...f, paid_amount: e.target.value })} /></Field>
          <Field label="Paid via"><select className="input" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}>{['bank', 'upi', 'cash', 'card'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select></Field>
        </div>}
      </Modal>
      <Modal open={!!pay} onClose={() => setPay(null)} size="sm" title={`Pay ${pay?.name}`} footer={<><button className="btn-secondary" onClick={() => setPay(null)}>Cancel</button><button className="btn-success" onClick={doPay}>Record payment</button></>}>
        {pay && <div className="space-y-4">
          <Field label="Amount (₹)"><input type="number" className="input" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} /></Field>
          <Field label="Mode"><select className="input" value={pay.mode} onChange={e => setPay({ ...pay, mode: e.target.value })}>{['bank', 'upi', 'cash', 'card'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select></Field>
          <Field label="Date"><input type="date" className="input" value={pay.paid_on} onChange={e => setPay({ ...pay, paid_on: e.target.value })} /></Field>
          <p className="text-xs text-ink-500">The payment is added to Expenses automatically.</p>
        </div>}
      </Modal>
    </>
  )
}

export default function Vendors() {
  const [tab, setTab] = useState('bills')
  return (
    <div>
      {tab === 'bills' && <PageHeader title="Vendors & bills" subtitle="Electricity, water, laundry, contractors and suppliers — bills, dues and payments" />}
      {tab === 'bills' && <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ key: 'bills', label: 'Bills & payments', icon: 'receipt' }, { key: 'vendors', label: 'Vendors', icon: 'truck' }]} />}
      {tab === 'bills' ? <Bills /> : (
        <CrudPage title="Vendors" subtitle="Everyone you pay regularly" endpoint="/vendors" singular="Vendor" perm="finance"
          headerExtra={<Tabs value={tab} onChange={setTab} className="mb-5" tabs={[{ key: 'bills', label: 'Bills & payments', icon: 'receipt' }, { key: 'vendors', label: 'Vendors', icon: 'truck' }]} />}
          columns={[
            { key: 'name', label: 'Vendor', render: v => <div><p className="font-semibold">{v.name}</p><p className="text-xs text-ink-500">{v.category}</p></div> },
            { key: 'contact_person', label: 'Contact', render: v => <div><p>{v.contact_person || '—'}</p><p className="text-xs text-ink-500">{v.phone}</p></div> },
            { key: 'billed', label: 'Total billed', align: 'right', money: true, render: v => money(v.billed) },
            { key: 'outstanding', label: 'Outstanding', align: 'right', money: true, render: v => +v.outstanding ? <b className="text-red-600">{money(v.outstanding)}</b> : '—' },
          ]}
          fields={[
            { name: 'name', label: 'Vendor name', required: true, span: 2 }, { name: 'category', label: 'Category', placeholder: 'Utility, Laundry, Maintenance…' },
            { name: 'contact_person', label: 'Contact person' }, { name: 'phone', label: 'Phone' }, { name: 'email', label: 'Email' },
            { name: 'gstin', label: 'GSTIN' }, { name: 'address', label: 'Address', type: 'textarea' },
          ]} />
      )}
    </div>
  )
}
