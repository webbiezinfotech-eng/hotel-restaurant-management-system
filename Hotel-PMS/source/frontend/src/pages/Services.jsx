import CrudPage from '../ui/CrudPage'
import { Badge } from '../ui'
import { money, titleCase } from '../core/format'

const CATS = [['room_service', 'Room service'], ['food', 'Food & beverage'], ['laundry', 'Laundry'], ['extra_bed', 'Extra bed'], ['transport', 'Pickup / drop & cabs'], ['minibar', 'Mini bar'], ['spa', 'Spa / wellness'], ['other', 'Other']]

export default function Services() {
  return (
    <CrudPage
      title="Services & extra charges" subtitle="Everything you can add to a guest's room bill — food, laundry, extra bed, pickup and more"
      endpoint="/services" singular="Service" perm="services" paginate={false}
      filters={[{ name: 'category', label: 'Category', options: CATS.map(([value, label]) => ({ value, label })) }]}
      columns={[
        { key: 'name', label: 'Service', render: s => <b>{s.name}</b> },
        { key: 'category', label: 'Category', render: s => <Badge>{titleCase(s.category)}</Badge> },
        { key: 'price', label: 'Price', align: 'right', money: true, render: s => <span><b>{money(s.price)}</b> <span className="text-xs text-ink-500">/ {s.unit}</span></span> },
        { key: 'tax_rate', label: 'GST', align: 'right', render: s => `${+s.tax_rate}%` },
        { key: 'used', label: 'Times used', align: 'right' },
      ]}
      fields={[
        { name: 'name', label: 'Service name', required: true, span: 2 },
        { name: 'category', label: 'Category', type: 'select', noEmpty: true, default: 'room_service', options: CATS.map(([value, label]) => ({ value, label })) },
        { name: 'price', label: 'Price (₹)', type: 'money', required: true },
        { name: 'unit', label: 'Charged per', placeholder: 'each / plate / piece / trip / night', default: 'each' },
        { name: 'tax_rate', label: 'GST %', type: 'number', default: 5 },
        { name: 'is_active', label: 'Available', type: 'toggle' },
      ]}
    />
  )
}
