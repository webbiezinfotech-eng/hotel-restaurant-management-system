import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFetch } from '../core/hooks'
import { useAuth } from '../core/auth'
import { money0, money, date, dateShort, titleCase } from '../core/format'
import { PageHeader, StatCard, Section, Loading, Badge, EmptyState, Icon, InfoBanner } from '../ui'
import { TrendChart, DonutChart, Gauge } from '../ui/Charts'
import BookingDrawer from '../app/BookingDrawer'

const SRC = { walk_in: 'Walk-in', phone: 'Phone', website: 'Website', ota: 'OTA', agent: 'Agent', corporate: 'Corporate' }

export default function Dashboard() {
  const { data: d, loading, reload } = useFetch('/dashboard', null, { interval: 60000 })
  const { user } = useAuth()
  const nav = useNavigate()
  const [open, setOpen] = useState(null)
  if (loading && !d) return <Loading />
  if (!d) return null
  const r = d.rooms
  const change = d.today.yesterday_revenue ? ((d.today.revenue - d.today.yesterday_revenue) / d.today.yesterday_revenue) * 100 : null
  const hour = new Date().getHours()
  return (
    <div className="space-y-5">
      <PageHeader title={`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${user?.name?.split(' ')[0]}`} subtitle={`${d.in_house_guests} guests in house tonight · ${d.upcoming_week} arrivals in the next 7 days`} />
      {(d.today.departures_pending > 0 || r.dirty > 0) && (
        <div className="grid md:grid-cols-2 gap-3">
          {d.today.departures_pending > 0 && <InfoBanner icon="logout" action={<button className="btn-dark btn-sm" onClick={() => nav('/front-desk')}>Front desk</button>}>{d.today.departures_pending} guest(s) are due to check out today.</InfoBanner>}
          {r.dirty > 0 && <InfoBanner tone="blue" icon="broom" action={<button className="btn-secondary btn-sm" onClick={() => nav('/housekeeping')}>Housekeeping</button>}>{r.dirty} room(s) need cleaning before they can be sold.</InfoBanner>}
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total rooms" value={r.total} icon="bed" hint={`${r.maintenance} maintenance · ${r.blocked} blocked`} onClick={() => nav('/rooms')} />
        <StatCard label="Available / occupied" value={<span>{r.available}<span className="text-ink-300 font-bold"> / </span>{r.occupied}</span>} icon="door" tone="brand" hint={`${r.reserved_today} reserved for today`} onClick={() => nav('/front-desk')} />
        <StatCard label="Today's check-ins" value={`${d.today.checkins_done} / ${d.today.checkins_done + d.today.arrivals_pending}`} icon="logIn" tone="green" hint={`${d.today.arrivals_pending} still to arrive`} onClick={() => nav('/front-desk')} />
        <StatCard label="Today's check-outs" value={`${d.today.checkouts_done} / ${d.today.checkouts_done + d.today.departures_pending}`} icon="logout" tone="amber" hint={`${d.today.departures_pending} still in room`} onClick={() => nav('/front-desk')} />
        <StatCard label="Today's revenue" value={money0(d.today.revenue)} icon="trendUp" tone="brand" trend={change} hint="collected vs yesterday" />
        <StatCard label="Pending payments" value={money0(d.pending_payments.amount)} icon="alert" tone="red" hint={`${d.pending_payments.count} bookings with a balance`} onClick={() => nav('/billing?tab=due')} />
        <StatCard label="Upcoming bookings" value={d.upcoming_week} icon="calendar" tone="blue" hint="arriving in next 7 days" onClick={() => nav('/bookings')} />
        <StatCard label="Housekeeping" value={d.housekeeping_open} icon="broom" tone="violet" hint={`${d.maintenance_open} maintenance open`} onClick={() => nav('/housekeeping')} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Section title="Room occupancy" subtitle="Tonight">
          <div className="p-5 flex flex-col items-center">
            <Gauge value={d.occupancy} label={`${r.occupied} of ${r.total} rooms`} size={200} />
            <div className="w-full mt-4"><TrendChart data={d.occupancy_trend} type="bar" height={150} format={v => `${Math.round(v)}%`} fullFormat={v => `${v}%`} series={['Occupancy']} /></div>
            <p className="text-[11px] text-ink-400">Last 14 days</p>
          </div>
        </Section>
        <Section className="lg:col-span-2" title="Monthly revenue" subtitle="Invoiced revenue vs expenses · last 12 months">
          <div className="p-4"><TrendChart data={d.monthly} type="bar" series={['Revenue', 'Expenses']} /></div>
        </Section>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Section className="lg:col-span-2" title="Upcoming bookings" actions={<button className="btn-ghost btn-xs" onClick={() => nav('/bookings')}>All bookings <Icon name="arrowRight" size={13} /></button>}>
          {d.upcoming.length ? (
            <div className="divide-y divide-ink-100">
              {d.upcoming.map(b => (
                <button key={b.id} onClick={() => setOpen(b.id)} className="w-full flex items-center gap-4 px-5 py-3 text-left hover:bg-ink-50">
                  <div className="w-12 text-center shrink-0"><p className="text-[10px] uppercase text-ink-400 font-bold">{new Date(b.check_in_date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short' })}</p><p className="text-lg font-extrabold leading-none">{b.check_in_date.slice(8)}</p></div>
                  <div className="flex-1 min-w-0"><p className="font-semibold text-sm truncate">{b.guest_name} {+b.is_vip ? <Badge tone="brand">VIP</Badge> : null}</p><p className="text-xs text-ink-500">{dateShort(b.check_in_date)} → {dateShort(b.check_out_date)} · {b.adults} adult{b.adults > 1 ? 's' : ''} · {SRC[b.source]}</p></div>
                  <Badge tone={b.room_no ? 'gray' : 'amber'}>{b.room_no ? `Room ${b.room_no}` : `${b.room_type} · unassigned`}</Badge>
                </button>
              ))}
            </div>
          ) : <EmptyState compact icon="calendar" title="No upcoming bookings" />}
        </Section>
        <Section title="Booking sources" subtitle="This month">
          <div className="p-5"><DonutChart data={d.sources.map(s => ({ label: SRC[s.source] || s.source, value: +s.c }))} format={v => `${v}`} centerLabel="Bookings" /></div>
        </Section>
      </div>
      <BookingDrawer id={open} onClose={() => setOpen(null)} onChanged={reload} />
    </div>
  )
}
