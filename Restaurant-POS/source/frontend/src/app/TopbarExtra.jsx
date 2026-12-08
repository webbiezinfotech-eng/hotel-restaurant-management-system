import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../core/auth'
import { useFetch } from '../core/hooks'
import { Icon } from '../ui'

/** Top bar: live count of QR orders waiting for staff approval + quick POS button. */
export default function TopbarExtra() {
  const { can } = useAuth()
  const nav = useNavigate()
  const allowed = can(['orders', 'pos'])
  const { data } = useFetch(allowed ? '/orders/board' : null, null, { interval: 20000 })
  const pending = (data || []).filter(o => o.pending_kots > 0)
  const prev = useRef(null)

  useEffect(() => {
    if (!data) return
    if (prev.current !== null && pending.length > prev.current) {
      toast(t => (
        <span className="flex items-center gap-2 cursor-pointer" onClick={() => { toast.dismiss(t.id); nav('/orders') }}>
          <Icon name="qr" size={16} /> New QR order from {pending[pending.length - 1]?.table_name ? `table ${pending[pending.length - 1].table_name}` : 'a table'}
        </span>
      ), { duration: 6000 })
    }
    prev.current = pending.length
  }, [data, pending.length]) // eslint-disable-line

  if (!allowed) return null
  return (
    <div className="flex items-center gap-2">
      {pending.length > 0 && (
        <button onClick={() => nav('/orders')} className="btn-sm btn bg-amber-50 text-amber-800 hover:bg-amber-100 pulse-ring">
          <Icon name="qr" size={15} />{pending.length} QR order{pending.length > 1 ? 's' : ''} to accept
        </button>
      )}
      {can('pos') && <button onClick={() => nav('/pos')} className="btn-primary btn-sm hidden sm:inline-flex"><Icon name="plus" size={15} />New order</button>}
    </div>
  )
}
