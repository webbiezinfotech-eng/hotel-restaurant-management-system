import CrudPage from '../ui/CrudPage'
import { money } from '../core/format'

export default function Suppliers() {
  return (
    <CrudPage
      title="Suppliers" subtitle="Vendors you buy raw materials from, with purchase totals and pending dues"
      endpoint="/suppliers" singular="Supplier" perm="inventory"
      columns={[
        { key: 'name', label: 'Supplier', render: r => <div><p className="font-semibold text-ink-900">{r.name}</p><p className="text-xs text-ink-500">{r.supplies || '—'}</p></div> },
        { key: 'contact_person', label: 'Contact', render: r => <div><p>{r.contact_person || '—'}</p><p className="text-xs text-ink-500">{r.phone}</p></div> },
        { key: 'gstin', label: 'GSTIN', render: r => <span className="font-mono text-xs">{r.gstin || '—'}</span> },
        { key: 'total_purchases', label: 'Purchased', align: 'right', money: true, render: r => money(r.total_purchases) },
        { key: 'outstanding', label: 'Outstanding', align: 'right', money: true, render: r => +r.outstanding ? <b className="text-red-600">{money(r.outstanding)}</b> : '—' },
      ]}
      fields={[
        { name: 'name', label: 'Supplier / firm name', required: true, span: 2 },
        { name: 'contact_person', label: 'Contact person' }, { name: 'phone', label: 'Phone' },
        { name: 'email', label: 'Email' }, { name: 'gstin', label: 'GSTIN' },
        { name: 'supplies', label: 'What they supply', span: 2, placeholder: 'Vegetables, dairy…' },
        { name: 'address', label: 'Address', type: 'textarea' },
      ]}
    />
  )
}
