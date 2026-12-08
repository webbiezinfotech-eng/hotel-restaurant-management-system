import { useNavigate } from 'react-router-dom'
import { useAuth } from '../core/auth'
import { useFetch } from '../core/hooks'
import { Icon } from '../ui'

/** Top bar: today's pending arrivals / departures + quick booking. */
export default function TopbarExtra() {
  const { can } = useAuth()
  const nav = useNavigate()
  const ok = can('frontdesk')
  const { data } = useFetch(ok ? '/frontdesk/today' : null, null, { interval: 60000 })
  if (!ok && !can('bookings')) return null
  return (
    <div className="flex items-center gap-2">
      {data && (data.arrivals.length > 0 || data.departures.length > 0) && (
        <button onClick={() => nav('/front-desk')} className="hidden md:inline-flex btn-sm btn bg-ink-100 text-ink-700 hover:bg-ink-200">
          <Icon name="logIn" size={14} />{data.arrivals.length} arriving<span className="text-ink-400">·</span><Icon name="logout" size={14} />{data.departures.length} leaving
        </button>
      )}
      <button onClick={() => nav('/bookings?new=1')} className="btn-primary btn-sm hidden sm:inline-flex"><Icon name="plus" size={15} />New booking</button>
    </div>
  )
}
