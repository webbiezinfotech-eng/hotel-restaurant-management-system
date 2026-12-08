import { useState } from 'react'
import { useFetch } from '../core/hooks'
import CrudPage from '../ui/CrudPage'
import { money, date, today, titleCase } from '../core/format'
import { Badge, Modal, Icon } from '../ui'
import api, { errMsg } from '../core/api'
import toast from 'react-hot-toast'

const MODES = ['cash', 'upi', 'card', 'bank', 'other'].map(v => ({ value: v, label: v.toUpperCase() }))

function Categories({ open, onClose, onChange }) {
  const { data, reload } = useFetch(open ? '/expense-categories' : null, { all: 1, active: 'all' })
  const [name, setName] = useState('')
  const add = async () => {
    if (!name.trim()) return
    try { await api.post('/expense-categories', { name, is_active: 1 }); setName(''); reload(); onChange() } catch (e) { toast.error(errMsg(e)) }
  }
  const toggle = async c => { try { await api.put(`/expense-categories/${c.id}`, { is_active: c.is_active ? 0 : 1 }); reload(); onChange() } catch (e) { toast.error(errMsg(e)) } }
  return (
    <Modal open={open} onClose={onClose} title="Expense categories" size="sm">
      <div className="flex gap-2 mb-4"><input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="New category name" onKeyDown={e => e.key === 'Enter' && add()} /><button className="btn-primary" onClick={add}>Add</button></div>
      <div className="divide-y divide-ink-100">
        {data?.map(c => (
          <div key={c.id} className="flex items-center justify-between py-2">
            <span className={`text-sm font-medium ${c.is_active ? 'text-ink-800' : 'text-ink-400 line-through'}`}>{c.name}</span>
            <button className="btn-ghost btn-xs" onClick={() => toggle(c)}>{c.is_active ? 'Disable' : 'Enable'}</button>
          </div>
        ))}
      </div>
    </Modal>
  )
}

export default function Expenses() {
  const { data: cats, reload } = useFetch('/expense-categories', { all: 1 })
  const [catOpen, setCatOpen] = useState(false)
  const catOpts = (cats || []).map(c => ({ value: String(c.id), label: c.name }))
  return (
    <>
      <CrudPage
        title="Expenses" subtitle="Day-to-day spending — bills, purchases, utilities, salaries" endpoint="/expenses" singular="Expense" perm="finance"
        dateRange filters={[{ name: 'category_id', label: 'Category', options: catOpts }, { name: 'payment_mode', label: 'Mode', options: MODES }]}
        summary={s => <>Total <b className="text-ink-900">{money(s.total_amount)}</b> · {s.count} entries</>}
        extraActions={<button className="btn-secondary" onClick={() => setCatOpen(true)}><Icon name="tag" size={16} />Categories</button>}
        columns={[
          { key: 'expense_date', label: 'Date', render: r => date(r.expense_date) },
          { key: 'title', label: 'Expense', render: r => <div><p className="font-semibold text-ink-900">{r.title}</p>{r.paid_to && <p className="text-xs text-ink-500">Paid to {r.paid_to}</p>}</div> },
          { key: 'category_name', label: 'Category', render: r => <Badge>{r.category_name}</Badge> },
          { key: 'payment_mode', label: 'Mode', render: r => <span className="text-xs font-semibold uppercase text-ink-600">{r.payment_mode}</span> },
          { key: 'source', label: 'Source', render: r => r.source === 'manual' ? <span className="text-xs text-ink-400">Manual</span> : <Badge tone="blue">{titleCase(r.source)}</Badge> },
          { key: 'amount', label: 'Amount', align: 'right', money: true, render: r => <b>{money(r.amount)}</b> },
        ]}
        exportCols={[{ key: 'expense_date', label: 'Date' }, { key: 'title', label: 'Expense' }, { key: 'category_name', label: 'Category' }, { key: 'paid_to', label: 'Paid to' }, { key: 'payment_mode', label: 'Mode' }, { key: 'reference', label: 'Reference' }, { key: 'amount', label: 'Amount', money: true }]}
        fields={[
          { name: 'title', label: 'What was it for?', required: true, span: 2, placeholder: 'e.g. Electricity bill — November' },
          { name: 'amount', label: 'Amount', type: 'money', required: true },
          { name: 'expense_date', label: 'Date', type: 'date', required: true, default: today() },
          { name: 'category_id', label: 'Category', type: 'select', required: true, options: catOpts },
          { name: 'payment_mode', label: 'Paid via', type: 'select', options: MODES, noEmpty: true, default: 'cash' },
          { name: 'paid_to', label: 'Paid to', placeholder: 'Vendor / person' },
          { name: 'reference', label: 'Bill / reference no.' },
          { name: 'note', label: 'Note', type: 'textarea' },
        ]}
      />
      <Categories open={catOpen} onClose={() => setCatOpen(false)} onChange={reload} />
    </>
  )
}
