import CrudPage from '../ui/CrudPage'
import { Badge } from '../ui'

export default function Categories() {
  return (
    <CrudPage
      title="Menu categories" subtitle="Group dishes — the order here is the order on the POS and the QR menu"
      endpoint="/menu-categories" singular="Category" perm="menu" paginate={false}
      columns={[
        { key: 'sort_order', label: '#', render: r => <span className="text-ink-400">{r.sort_order}</span> },
        { key: 'name', label: 'Category', render: r => <div><p className="font-semibold text-ink-900">{r.name}</p>{r.description && <p className="text-xs text-ink-500">{r.description}</p>}</div> },
        { key: 'item_count', label: 'Dishes', render: r => <Badge>{r.item_count} items</Badge> },
        { key: 'is_active', label: 'Status', render: r => <Badge tone={+r.is_active ? 'green' : 'gray'} dot>{+r.is_active ? 'Visible' : 'Hidden'}</Badge> },
      ]}
      fields={[
        { name: 'name', label: 'Category name', required: true, span: 2 },
        { name: 'description', label: 'Short description', span: 2 },
        { name: 'sort_order', label: 'Display order', type: 'number', default: 0 },
        { name: 'is_active', label: 'Show on POS & QR menu', type: 'toggle' },
      ]}
    />
  )
}
