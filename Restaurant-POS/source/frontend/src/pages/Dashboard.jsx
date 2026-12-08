import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFetch } from '../core/hooks'
import { useAuth } from '../core/auth'
import { money, money0, time, titleCase, pct } from '../core/format'
import { PageHeader, StatCard, Section, Segmented, Loading, Badge, EmptyState, Icon, InfoBanner } from '../ui'
import { TrendChart, DonutChart, HBarList } from '../ui/Charts'

const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' }

export default function Dashboard() {
  const [trend, setTrend] = useState('daily')
  const [period, setPeriod] = useState('today')
  const { data: d, loading } = useFetch('/dashboard', { trend, period }, { interval: 60000 })
  const { user } = useAuth()
  const nav = useNavigate()
  if (loading && !d) return <Loading />
  if (!d) return null
  const t = d.today
  const change = t.yesterday_sales ? ((t.sales - t.yesterday_sales) / t.yesterday_sales) * 100 : null
  const hour = new Date().getHours()

  return (
    <div className="space-y-5">
      <PageHeader title={`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${user?.name?.split(' ')[0]}`} subtitle="Here's how the restaurant is doing today." />

      {(d.orders.qr_pending > 0 || d.low_stock > 0) && (
        <div className="grid md:grid-cols-2 gap-3">
          {d.orders.qr_pending > 0 && <InfoBanner icon="qr" action={<button className="btn-dark btn-sm" onClick={() => nav('/orders')}>Review</button>}>{d.orders.qr_pending} QR order(s) are waiting for staff approval.</InfoBanner>}
          {d.low_stock > 0 && <InfoBanner tone="red" icon="alert" action={<button className="btn-secondary btn-sm" onClick={() => nav('/inventory/stock')}>View stock</button>}>{d.low_stock} stock item(s) are at or below the minimum level.</InfoBanner>}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Today's sales" value={money0(t.sales)} icon="trendUp" tone="brand" trend={change} hint="vs yesterday" />
        <StatCard label="Total orders" value={d.orders.total} icon="orders" hint={`${t.bills} billed · avg ${money0(t.avg_bill)}`} onClick={() => nav('/orders')} />
        <StatCard label="Pending orders" value={d.orders.pending} icon="clock" tone="amber" hint="in kitchen / on tables" onClick={() => nav('/orders')} />
        <StatCard label="Completed orders" value={d.orders.completed} icon="checkCircle" tone="green" hint={`${d.orders.cancelled} cancelled`} />
        <StatCard label="Today's expenses" value={money0(t.expenses)} icon="wallet" tone="red" onClick={() => nav('/expenses')} />
        <StatCard label="Profit estimate" value={money0(t.profit)} icon="sparkles" tone={t.profit >= 0 ? 'green' : 'red'} hint="sales excl. GST − expenses" />
        <StatCard label="GST collected" value={money0(t.tax)} icon="percent" tone="violet" hint={`Discounts ${money0(t.discount)}`} />
        <StatCard label="Tables occupied" value={`${d.tables.occupied}/${d.tables.total}`} icon="table" tone="blue" hint={pct(d.tables.total ? (d.tables.occupied * 100) / d.tables.total : 0) + ' occupancy'} onClick={() => nav('/tables')} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Section className="lg:col-span-2" title="Sales vs expenses" subtitle={trend === 'daily' ? 'Last 14 days' : trend === 'weekly' ? 'Last 12 weeks' : 'Last 12 months'}
          actions={<Segmented size="sm" value={trend} onChange={setTrend} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} />}>
          <div className="p-4"><TrendChart data={d.trend} type={trend === 'daily' ? 'area' : 'bar'} series={['Sales', 'Expenses']} /></div>
        </Section>
        <Section title="Best-selling items" actions={<Segmented size="sm" value={period} onChange={setPeriod} options={[{ value: 'today', label: 'Today' }, { value: 'week', label: '7d' }, { value: 'month', label: 'Month' }]} />}>
          <div className="p-5"><HBarList data={d.best_sellers.map(b => ({ label: b.name, value: +b.qty, sub: money0(b.revenue) }))} format={v => `${v} sold`} empty="No sales yet in this period" /></div>
        </Section>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Section title="Payment modes · today">
          <div className="p-5"><DonutChart data={d.payment_modes.map(m => ({ label: titleCase(m.mode), value: +m.amount }))} centerLabel="Collected" /></div>
        </Section>
        <Section title="Order types · today">
          <div className="p-5"><DonutChart data={d.order_types.map(o => ({ label: `${TYPE[o.order_type]} (${o.c})`, value: +o.amount }))} centerLabel="Sales" /></div>
        </Section>
        <Section title="Today's reservations" actions={<button className="btn-ghost btn-xs" onClick={() => nav('/tables?tab=reservations')}>All</button>}>
          {d.reservations.length ? (
            <div className="divide-y divide-ink-100">
              {d.reservations.map(r => (
                <div key={r.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="w-12 text-center"><p className="text-sm font-bold">{time(r.reserved_for)}</p></div>
                  <div className="flex-1 min-w-0"><p className="text-sm font-semibold truncate">{r.name}</p><p className="text-xs text-ink-500 truncate">{r.party_size} guests{r.note ? ` · ${r.note}` : ''}</p></div>
                  <Badge tone={r.status === 'seated' ? 'green' : 'blue'}>{r.table_name || 'No table'}</Badge>
                </div>
              ))}
            </div>
          ) : <EmptyState compact icon="calendar" title="No reservations today" />}
        </Section>
      </div>

      <Section title="Recent bills" actions={<button className="btn-ghost btn-xs" onClick={() => nav('/bills')}>View all <Icon name="arrowRight" size={13} /></button>}>
        <div className="divide-y divide-ink-100">
          {d.recent_bills.map(b => (
            <div key={b.id} className="flex items-center gap-4 px-5 py-3 text-sm">
              <span className="font-mono text-xs text-ink-500 w-24">{b.bill_no}</span>
              <span className="flex-1 truncate">{b.table_name ? `Table ${b.table_name}` : TYPE[b.order_type]}{b.customer_name && <span className="text-ink-500"> · {b.customer_name}</span>}</span>
              <span className="text-xs text-ink-400">{time(b.created_at)}</span>
              <Badge tone={b.payment_status === 'paid' ? 'green' : 'amber'}>{titleCase(b.payment_status)}</Badge>
              <b className="w-24 text-right">{money(b.grand_total)}</b>
            </div>
          ))}
          {!d.recent_bills.length && <EmptyState compact icon="receipt" title="No bills yet" />}
        </div>
      </Section>
    </div>
  )
}
