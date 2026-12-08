import CrudPage from '../ui/CrudPage'
import { Badge } from '../ui'
import { money, date, today } from '../core/format'

export default function Coupons() {
  return (
    <CrudPage
      title="Coupons & offers" subtitle="Discount codes cashiers can apply at billing"
      endpoint="/coupons" singular="Coupon" perm="customers" paginate={false}
      columns={[
        { key: 'code', label: 'Code', render: r => <div><p className="font-mono font-bold text-ink-900">{r.code}</p><p className="text-xs text-ink-500">{r.description}</p></div> },
        { key: 'value', label: 'Discount', render: r => <b>{r.discount_type === 'percent' ? `${+r.value}%` : money(r.value)}</b> },
        { key: 'rules', label: 'Conditions', render: r => <span className="text-xs text-ink-600">{+r.min_order ? `Min ${money(r.min_order)}` : 'No minimum'}{+r.max_discount ? ` · up to ${money(r.max_discount)}` : ''}</span> },
        { key: 'valid', label: 'Valid', render: r => <span className="text-xs">{r.valid_from ? date(r.valid_from) : 'Any time'} → {r.valid_to ? date(r.valid_to) : 'no end'}</span> },
        { key: 'used', label: 'Used', render: r => `${r.used_count}${+r.usage_limit ? ` / ${r.usage_limit}` : ''}` },
        { key: 'is_active', label: 'Status', render: r => { const exp = r.valid_to && r.valid_to < today(); return <Badge tone={!+r.is_active ? 'gray' : exp ? 'red' : 'green'} dot>{!+r.is_active ? 'Off' : exp ? 'Expired' : 'Active'}</Badge> } },
      ]}
      fields={[
        { name: 'code', label: 'Coupon code', required: true, placeholder: 'SAVE10' },
        { name: 'discount_type', label: 'Type', type: 'select', noEmpty: true, default: 'percent', options: [{ value: 'percent', label: 'Percentage (%)' }, { value: 'flat', label: 'Flat amount (₹)' }] },
        { name: 'value', label: 'Discount value', type: 'number', required: true },
        { name: 'min_order', label: 'Minimum bill (₹)', type: 'number' },
        { name: 'max_discount', label: 'Max discount (₹)', type: 'number', hint: 'For % coupons. 0 = no cap' },
        { name: 'usage_limit', label: 'Usage limit', type: 'number', hint: '0 = unlimited' },
        { name: 'valid_from', label: 'Valid from', type: 'date' }, { name: 'valid_to', label: 'Valid till', type: 'date' },
        { name: 'description', label: 'Description', span: 2 },
        { name: 'is_active', label: 'Active', type: 'toggle' },
      ]}
    />
  )
}
