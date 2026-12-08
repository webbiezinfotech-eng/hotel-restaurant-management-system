import { useState } from 'react'
import { useFetch } from '../core/hooks'
import { useBrand } from '../core/brand'
import { money, money0, date, dateTime, monthLabel, titleCase, ymd, pct } from '../core/format'
import { exportExcel, exportPdf } from '../core/exporter'
import { PageHeader, Tabs, DateRange, Section, DataTable, Loading, StatCard, Icon, Segmented, Badge, KeyVal, Dropdown } from '../ui'
import { TrendChart, DonutChart, HBarList } from '../ui/Charts'

const SRC = { walk_in: 'Walk-in', phone: 'Phone', website: 'Website', ota: 'OTA', agent: 'Agent', corporate: 'Corporate' }

function ExportBtn({ title, columns, rows, summary, range }) {
  const brand = useBrand()
  const go = kind => (kind === 'pdf' ? exportPdf : exportExcel)({ title, subtitle: `Period: ${date(range.from)} – ${date(range.to)}`, columns, rows, summary, business: brand.business_name, filename: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${range.from}-${range.to}` })
  return <Dropdown trigger={<button className="btn-secondary btn-sm"><Icon name="download" size={14} />Export</button>} items={[{ label: 'Excel (.xlsx)', icon: 'download', onClick: () => go('xlsx') }, { label: 'PDF', icon: 'printer', onClick: () => go('pdf') }]} />
}
const tfoot = cells => <tfoot><tr className="bg-ink-50 font-bold">{cells.map((c, i) => <td key={i} className={`px-4 py-3 ${i ? 'text-right tabular-nums' : ''}`}>{c}</td>)}</tr></tfoot>

function Revenue({ range }) {
  const [group, setGroup] = useState('day')
  const { data } = useFetch('/reports/revenue', { ...range, group })
  if (!data) return <Loading />
  const t = data.totals
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total invoiced" value={money0(t.total)} icon="receipt" tone="brand" hint={`${t.invoices} invoices`} />
        <StatCard label="Room revenue" value={money0(t.room_revenue)} icon="bed" hint={`${t.nights} room-nights`} />
        <StatCard label="Services revenue" value={money0(t.service_revenue)} icon="coffee" tone="amber" />
        <StatCard label="GST" value={money0(t.tax)} icon="percent" tone="violet" />
      </div>
      <div className="grid lg:grid-cols-3 gap-5">
        <Section className="lg:col-span-2" title="Revenue trend" actions={<Segmented size="sm" value={group} onChange={setGroup} options={[{ value: 'day', label: 'Daily' }, { value: 'month', label: 'Monthly' }]} />}>
          <div className="p-4"><TrendChart type="bar" data={data.rows.map(r => ({ label: group === 'day' ? r.period.slice(8) : monthLabel(r.period).slice(0, 3), tip: group === 'day' ? date(r.period) : monthLabel(r.period), value: +r.room_revenue, value2: +r.service_revenue }))} series={['Rooms', 'Services']} /></div>
        </Section>
        <Section title="Services by category"><div className="p-5"><DonutChart data={data.services.map(s => ({ label: titleCase(s.category), value: +s.amount }))} centerLabel="Services" /></div></Section>
      </div>
      <Section title={group === 'day' ? 'Daily revenue' : 'Monthly revenue'} actions={<ExportBtn title="Revenue report" range={range} rows={data.rows} columns={[{ key: 'period', label: 'Period' }, { key: 'invoices', label: 'Invoices', number: true }, { key: 'nights', label: 'Room-nights', number: true }, { key: 'room_revenue', label: 'Room revenue', money: true }, { key: 'service_revenue', label: 'Services', money: true }, { key: 'tax', label: 'GST', money: true }, { key: 'total', label: 'Total', money: true }, { key: 'balance', label: 'Unpaid', money: true }]} summary={[['Total', t.total], ['GST', t.tax]]} />}>
        <DataTable rows={data.rows} rowKey="period" dense columns={[
          { key: 'period', label: 'Period', render: r => <b>{group === 'day' ? date(r.period) : monthLabel(r.period)}</b> }, { key: 'invoices', label: 'Invoices', align: 'right' }, { key: 'nights', label: 'Nights', align: 'right' },
          { key: 'room_revenue', label: 'Rooms', align: 'right', render: r => money(r.room_revenue) }, { key: 'service_revenue', label: 'Services', align: 'right', render: r => money(r.service_revenue) },
          { key: 'tax', label: 'GST', align: 'right', render: r => money(r.tax) }, { key: 'total', label: 'Total', align: 'right', render: r => <b>{money(r.total)}</b> },
        ]} footer={data.rows.length > 0 && tfoot(['Total', t.invoices, t.nights, money(t.room_revenue), money(t.service_revenue), money(t.tax), money(t.total)])} />
      </Section>
    </div>
  )
}

function Occupancy({ range }) {
  const { data } = useFetch('/reports/occupancy', range)
  if (!data) return <Loading />
  const t = data.totals
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Occupancy" value={pct(t.occupancy)} icon="bed" tone="brand" hint={`${t.room_nights_sold} of ${t.room_nights_available} room-nights`} />
        <StatCard label="ADR (avg daily rate)" value={money0(t.adr)} icon="tag" hint="room revenue ÷ nights sold" />
        <StatCard label="RevPAR" value={money0(t.revpar)} icon="trendUp" tone="green" hint="room revenue ÷ rooms available" />
        <StatCard label="Room revenue" value={money0(t.room_revenue)} icon="wallet" tone="violet" />
      </div>
      <Section title="Daily occupancy %"><div className="p-4"><TrendChart type="area" data={data.rows.map(r => ({ label: r.date.slice(8), tip: `${date(r.date)} · ${r.sold}/${r.rooms} rooms`, value: r.occupancy }))} format={v => `${Math.round(v)}%`} fullFormat={v => `${v}%`} series={['Occupancy']} /></div></Section>
      <div className="grid lg:grid-cols-[1fr_1.4fr] gap-5">
        <Section title="By room type"><div className="p-5"><HBarList data={data.by_type.map(t => ({ label: t.room_type, value: t.occupancy, sub: `${t.sold} nights · ${t.rooms} rooms` }))} format={v => `${v}%`} /></div></Section>
        <Section title="Occupancy register" actions={<ExportBtn title="Occupancy report" range={range} rows={data.rows} columns={[{ key: 'date', label: 'Date' }, { key: 'rooms', label: 'Rooms', number: true }, { key: 'sold', label: 'Occupied', number: true }, { key: 'occupancy', label: 'Occupancy %', number: true }, { key: 'adr', label: 'ADR', money: true }, { key: 'revpar', label: 'RevPAR', money: true }, { key: 'room_revenue', label: 'Room revenue', money: true }]} summary={[['Occupancy %', t.occupancy], ['ADR', t.adr], ['RevPAR', t.revpar]]} />}>
          <div className="max-h-[420px] overflow-y-auto"><DataTable rows={data.rows} rowKey="date" dense columns={[{ key: 'date', label: 'Date', render: r => date(r.date) }, { key: 'sold', label: 'Occupied', align: 'right', render: r => `${r.sold}/${r.rooms}` }, { key: 'occupancy', label: 'Occ.', align: 'right', render: r => <b>{r.occupancy}%</b> }, { key: 'adr', label: 'ADR', align: 'right', render: r => money0(r.adr) }, { key: 'revpar', label: 'RevPAR', align: 'right', render: r => money0(r.revpar) }]} /></div>
        </Section>
      </div>
    </div>
  )
}

function BookingsRep({ range }) {
  const { data } = useFetch('/reports/bookings', range)
  const { data: c } = useFetch('/reports/cancellations', range)
  if (!data) return <Loading />
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Bookings made" value={data.list.length} icon="calendar" tone="brand" />
        <StatCard label="Avg. stay" value={`${data.avg_stay} nights`} icon="bed" />
        <StatCard label="Avg. booking lead time" value={`${data.avg_lead_days} days`} icon="clock" />
        <StatCard label="Cancelled / no-show" value={c?.rows?.length ?? '—'} icon="ban" tone="red" hint={c ? `${money0(c.lost)} lost · ${money0(c.charges)} charged` : ''} />
      </div>
      <div className="grid lg:grid-cols-2 gap-5">
        <Section title="Bookings by source"><div className="p-5"><DonutChart data={data.by_source.map(s => ({ label: SRC[s.source] || s.source, value: +s.bookings }))} format={v => `${v}`} centerLabel="Bookings" /></div></Section>
        <Section title="By status"><div className="p-5"><HBarList data={data.by_status.map(s => ({ label: titleCase(s.status), value: +s.bookings }))} /></div></Section>
      </div>
      <Section title="Booking register" actions={<ExportBtn title="Booking report" range={range} rows={data.list} columns={[{ key: 'booking_no', label: 'Booking' }, { key: 'created_at', label: 'Booked on' }, { key: 'guest_name', label: 'Guest' }, { key: 'guest_phone', label: 'Phone' }, { key: 'room_no', label: 'Room' }, { key: 'check_in_date', label: 'Check-in' }, { key: 'check_out_date', label: 'Check-out' }, { key: 'source', label: 'Source' }, { key: 'status', label: 'Status' }, { key: 'rate_per_night', label: 'Rate', money: true }]} />}>
        <div className="max-h-[420px] overflow-y-auto"><DataTable rows={data.list} rowKey="booking_no" dense columns={[{ key: 'booking_no', label: 'Booking' }, { key: 'guest_name', label: 'Guest' }, { key: 'room_no', label: 'Room', render: b => b.room_no || '—' }, { key: 'stay', label: 'Stay', render: b => `${date(b.check_in_date)} → ${date(b.check_out_date)}` }, { key: 'source', label: 'Source', render: b => SRC[b.source] }, { key: 'status', label: 'Status', render: b => titleCase(b.status) }]} /></div>
      </Section>
      {c && <Section title="Cancellations & no-shows" actions={<ExportBtn title="Cancellation report" range={range} rows={c.rows} columns={[{ key: 'booking_no', label: 'Booking' }, { key: 'guest_name', label: 'Guest' }, { key: 'status', label: 'Type' }, { key: 'cancelled_at', label: 'Date' }, { key: 'cancel_reason', label: 'Reason' }, { key: 'cancellation_charge', label: 'Charge', money: true }, { key: 'lost_revenue', label: 'Lost revenue', money: true }]} />}>
        <DataTable rows={c.rows} rowKey="booking_no" dense columns={[{ key: 'booking_no', label: 'Booking' }, { key: 'guest_name', label: 'Guest' }, { key: 'status', label: 'Type', render: r => <Badge tone="red">{titleCase(r.status)}</Badge> }, { key: 'cancel_reason', label: 'Reason' }, { key: 'cancellation_charge', label: 'Charged', align: 'right', render: r => money(r.cancellation_charge) }, { key: 'lost_revenue', label: 'Lost', align: 'right', render: r => money(r.lost_revenue) }]} />
      </Section>}
    </div>
  )
}

function Movements({ range }) {
  const { data } = useFetch('/reports/movements', range)
  if (!data) return <Loading />
  const cols = [{ key: 'booking_no', label: 'Booking' }, { key: 'guest_name', label: 'Guest' }, { key: 'guest_phone', label: 'Phone' }, { key: 'nationality', label: 'Nationality' }, { key: 'id_type', label: 'ID type' }, { key: 'id_number', label: 'ID no.' }, { key: 'room_no', label: 'Room' }, { key: 'adults', label: 'Adults', number: true }, { key: 'actual_check_in', label: 'Checked in' }, { key: 'actual_check_out', label: 'Checked out' }, { key: 'by_name', label: 'By' }]
  const tbl = (rows, k) => <DataTable rows={rows} rowKey="booking_no" dense columns={[{ key: 'when', label: 'When', render: b => <span className="text-xs">{dateTime(b[k])}</span> }, { key: 'guest_name', label: 'Guest', render: b => <div><p>{b.guest_name}</p><p className="text-xs text-ink-500">{b.guest_phone} · {b.nationality}</p></div> }, { key: 'room_no', label: 'Room' }, { key: 'id', label: 'ID', render: b => <span className="text-xs">{b.id_type} {b.id_number}</span> }, { key: 'by_name', label: 'By', render: b => <span className="text-xs">{b.by_name}</span> }]} />
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Section title={`Check-ins (${data.check_ins.length})`} subtitle="Guest register — useful for police / C-Form records" actions={<ExportBtn title="Check-in register" range={range} rows={data.check_ins} columns={cols} />}>{tbl(data.check_ins, 'actual_check_in')}</Section>
      <Section title={`Check-outs (${data.check_outs.length})`} actions={<ExportBtn title="Check-out register" range={range} rows={data.check_outs} columns={cols} />}>{tbl(data.check_outs, 'actual_check_out')}</Section>
    </div>
  )
}

function Payments({ range }) {
  const { data } = useFetch('/reports/payments', range)
  if (!data) return <Loading />
  const total = data.rows.reduce((a, r) => a + r.net, 0)
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Section title="Collections by mode"><div className="p-5"><DonutChart data={data.rows.map(r => ({ label: titleCase(r.mode), value: r.net }))} centerLabel="Net" /></div></Section>
      <Section title="Payment report" actions={<ExportBtn title="Payment report" range={range} rows={data.rows} columns={[{ key: 'mode', label: 'Mode' }, { key: 'count', label: 'Txns', number: true }, { key: 'received', label: 'Received', money: true }, { key: 'refunded', label: 'Refunded', money: true }, { key: 'net', label: 'Net', money: true }]} />}>
        <DataTable rows={data.rows} rowKey="mode" columns={[{ key: 'mode', label: 'Mode', render: r => <b>{titleCase(r.mode)}</b> }, { key: 'count', label: 'Txns', align: 'right' }, { key: 'received', label: 'Received', align: 'right', render: r => money(r.received) }, { key: 'refunded', label: 'Refunded', align: 'right', render: r => money(r.refunded) }, { key: 'net', label: 'Net', align: 'right', render: r => <b>{money(r.net)}</b> }]} footer={tfoot(['Total', '', '', '', money(total)])} />
        <div className="px-5 py-3 border-t border-ink-100 space-y-1">
          {data.kinds.map(k => <KeyVal key={k.kind} k={`${titleCase(k.kind)} (${k.count})`} v={money(k.amount)} />)}
          <KeyVal k={`Outstanding now (${data.outstanding.count} bookings)`} v={<span className="text-red-600">{money(data.outstanding.amount)}</span>} strong />
        </div>
      </Section>
    </div>
  )
}

function GuestsRep({ range }) {
  const { data } = useFetch('/reports/guests', range)
  if (!data) return <Loading />
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4"><StatCard label="New guests" value={data.new_guests} icon="user" tone="brand" /><StatCard label="Repeat guests who stayed" value={data.repeat_guests} icon="heart" tone="green" /></div>
      <div className="grid lg:grid-cols-2 gap-5">
        <Section title="Where guests come from"><div className="p-5"><HBarList data={data.by_city.map(c => ({ label: c.city, value: +c.stays }))} format={v => `${v} stays`} /></div></Section>
        <Section title="Nationality"><div className="p-5"><DonutChart data={data.by_nationality.map(n => ({ label: n.nationality, value: +n.stays }))} format={v => `${v}`} centerLabel="Stays" /></div></Section>
      </div>
      <Section title="Top guests (all time)" actions={<ExportBtn title="Guest history" range={range} rows={data.top} columns={[{ key: 'name', label: 'Guest' }, { key: 'phone', label: 'Phone' }, { key: 'city', label: 'City' }, { key: 'total_stays', label: 'Stays', number: true }, { key: 'total_nights', label: 'Nights', number: true }, { key: 'total_spent', label: 'Spent', money: true }, { key: 'last_stay_at', label: 'Last stay' }]} />}>
        <DataTable rows={data.top} dense columns={[{ key: 'name', label: 'Guest', render: g => <b>{g.name}</b> }, { key: 'city', label: 'City' }, { key: 'total_stays', label: 'Stays', align: 'right' }, { key: 'total_nights', label: 'Nights', align: 'right' }, { key: 'total_spent', label: 'Spent', align: 'right', render: g => money(g.total_spent) }, { key: 'last', label: 'Last stay', render: g => date(g.last_stay_at) }]} />
      </Section>
    </div>
  )
}

function Gst({ range }) {
  const { data } = useFetch('/reports/gst', range)
  if (!data) return <Loading />
  const t = data.totals
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Room value" value={money0(t.room_value)} icon="bed" />
        <StatCard label="GST on rooms" value={money(t.room_tax)} icon="percent" tone="violet" />
        <StatCard label="GST on services" value={money(t.service_tax)} icon="percent" tone="violet" />
        <StatCard label="Total GST" value={money(t.total_tax)} icon="percent" tone="brand" hint={`CGST ${money0(t.cgst)} + SGST ${money0(t.sgst)}`} />
      </div>
      <Section title="Room GST by slab" subtitle={`SAC ${data.sac} · GSTIN ${data.gstin || '—'}`}>
        <DataTable rows={data.slabs} rowKey="rate" dense columns={[{ key: 'rate', label: 'Slab', render: s => <b>{s.rate}%</b> }, { key: 'invoices', label: 'Invoices', align: 'right' }, { key: 'taxable', label: 'Taxable value', align: 'right', render: s => money(s.taxable) }, { key: 'tax', label: 'GST', align: 'right', render: s => money(s.tax) }]} />
      </Section>
      <Section title="Invoice-wise GST register" actions={<ExportBtn title="GST register" range={range} rows={data.rows} columns={[{ key: 'invoice_no', label: 'Invoice' }, { key: 'created_at', label: 'Date' }, { key: 'guest_name', label: 'Guest' }, { key: 'guest_gstin', label: 'Guest GSTIN' }, { key: 'room_value', label: 'Room value', money: true }, { key: 'room_tax_rate', label: 'Room GST %', number: true }, { key: 'room_tax', label: 'Room GST', money: true }, { key: 'service_charges', label: 'Services', money: true }, { key: 'service_tax', label: 'Service GST', money: true }, { key: 'cgst', label: 'CGST', money: true }, { key: 'sgst', label: 'SGST', money: true }, { key: 'grand_total', label: 'Invoice total', money: true }]} summary={[['Total GST', t.total_tax], ['CGST', t.cgst], ['SGST', t.sgst]]} />}>
        <div className="max-h-[420px] overflow-y-auto"><DataTable rows={data.rows} rowKey="invoice_no" dense columns={[{ key: 'invoice_no', label: 'Invoice' }, { key: 'created_at', label: 'Date', render: r => date(r.created_at) }, { key: 'guest_name', label: 'Guest' }, { key: 'room_value', label: 'Room', align: 'right', render: r => money(r.room_value) }, { key: 'room_tax_rate', label: '%', align: 'right', render: r => `${+r.room_tax_rate}%` }, { key: 'total_tax', label: 'GST', align: 'right', render: r => money(r.total_tax) }, { key: 'grand_total', label: 'Total', align: 'right', render: r => <b>{money(r.grand_total)}</b> }]} /></div>
      </Section>
    </div>
  )
}

function Expenses({ range }) {
  const { data } = useFetch('/reports/expenses', range)
  if (!data) return <Loading />
  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-2 gap-5">
        <Section title="Expenses by category"><div className="p-5"><DonutChart data={data.rows.map(r => ({ label: r.category, value: +r.amount }))} centerLabel="Spent" /></div></Section>
        <Section title="Summary" actions={<ExportBtn title="Expense summary" range={range} rows={data.rows} columns={[{ key: 'category', label: 'Category' }, { key: 'count', label: 'Entries', number: true }, { key: 'amount', label: 'Amount', money: true }]} summary={[['Total', data.total]]} />}>
          <DataTable rows={data.rows} rowKey="category" dense columns={[{ key: 'category', label: 'Category', render: r => <b>{r.category}</b> }, { key: 'count', label: 'Entries', align: 'right' }, { key: 'amount', label: 'Amount', align: 'right', render: r => money(r.amount) }]} footer={tfoot(['Total', '', money(data.total)])} />
        </Section>
      </div>
      <Section title="Expense register" actions={<ExportBtn title="Expense register" range={range} rows={data.list} columns={[{ key: 'expense_date', label: 'Date' }, { key: 'title', label: 'Expense' }, { key: 'category_name', label: 'Category' }, { key: 'paid_to', label: 'Paid to' }, { key: 'payment_mode', label: 'Mode' }, { key: 'amount', label: 'Amount', money: true }]} />}>
        <div className="max-h-[420px] overflow-y-auto"><DataTable rows={data.list} dense columns={[{ key: 'expense_date', label: 'Date', render: r => date(r.expense_date) }, { key: 'title', label: 'Expense' }, { key: 'category_name', label: 'Category', render: r => <Badge>{r.category_name}</Badge> }, { key: 'amount', label: 'Amount', align: 'right', render: r => money(r.amount) }]} /></div>
      </Section>
    </div>
  )
}

function Pnl({ range }) {
  const { data: d } = useFetch('/reports/pnl', range)
  if (!d) return <Loading />
  const rows = [['Room revenue', d.room_revenue, ''], ['Services & F&B', d.service_revenue, ''], ['Cancellation income', d.cancellation_income, ''], ['Total revenue (excl. GST)', d.revenue, 'strong'], ...d.expenses.map(e => [e.category, -e.amount, '']), ['Net profit', d.net_profit, 'total']]
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Revenue (excl. GST)" value={money0(d.revenue)} icon="trendUp" tone="brand" hint={`${d.invoices} invoices`} />
        <StatCard label="Expenses" value={money0(d.total_expenses)} icon="wallet" tone="red" />
        <StatCard label="Net profit" value={money0(d.net_profit)} icon="sparkles" tone={d.net_profit >= 0 ? 'green' : 'red'} hint={`${d.margin}% margin`} />
        <StatCard label="Net cash flow" value={money0(d.net_cash_flow)} icon="cash" tone={d.net_cash_flow >= 0 ? 'green' : 'red'} hint={`in ${money0(d.cash_in)} · out ${money0(d.cash_out)}`} />
      </div>
      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-5">
        <Section title="Profit & loss" actions={<ExportBtn title="Profit and loss" range={range} rows={rows.map(([k, v]) => ({ k, v }))} columns={[{ key: 'k', label: 'Particulars' }, { key: 'v', label: 'Amount', money: true }]} summary={[['GST collected', d.gst_collected], ['Receivables', d.receivables], ['Payables', d.payables]]} />}>
          <div className="px-5 py-3">
            {rows.map(([k, v, s], i) => (
              <div key={i} className={`flex justify-between py-2 text-sm ${s === 'total' ? 'border-t-2 border-ink-900 mt-2 pt-3 text-base' : s ? 'border-t border-ink-200 mt-1' : ''}`}>
                <span className={s ? 'font-bold' : 'text-ink-600 pl-3'}>{k}</span>
                <span className={`tabular-nums ${s ? 'font-extrabold' : ''} ${v < 0 ? 'text-red-600' : ''} ${s === 'total' ? (v >= 0 ? 'text-emerald-700' : 'text-red-600') : ''}`}>{v < 0 ? `(${money(-v)})` : money(v)}</span>
              </div>
            ))}
            <div className="mt-4 rounded-lg bg-ink-50 p-3 text-xs space-y-1">
              <KeyVal k="GST collected (payable to govt.)" v={money(d.gst_collected)} />
              <KeyVal k="Guests owe you" v={money(d.receivables)} />
              <KeyVal k="You owe vendors" v={money(d.payables)} />
            </div>
          </div>
        </Section>
        <Section title="Month by month · revenue, expenses & cash">
          <div className="p-4"><TrendChart type="bar" data={d.monthly.map(m => ({ label: monthLabel(m.month).slice(0, 3), tip: monthLabel(m.month), value: m.revenue, value2: m.expenses }))} series={['Revenue', 'Expenses']} /></div>
          <DataTable rows={d.monthly} rowKey="month" dense columns={[{ key: 'month', label: 'Month', render: m => monthLabel(m.month) }, { key: 'revenue', label: 'Revenue', align: 'right', render: m => money0(m.revenue) }, { key: 'expenses', label: 'Expenses', align: 'right', render: m => money0(m.expenses) }, { key: 'profit', label: 'Profit', align: 'right', render: m => <b className={m.profit < 0 ? 'text-red-600' : 'text-emerald-700'}>{money0(m.profit)}</b> }, { key: 'cash_in', label: 'Cash in', align: 'right', render: m => money0(m.cash_in) }, { key: 'net_cash', label: 'Net cash', align: 'right', render: m => money0(m.net_cash) }]} />
        </Section>
      </div>
    </div>
  )
}

function StaffRep({ range }) {
  const { data } = useFetch('/reports/staff', range)
  if (!data) return <Loading />
  return (
    <Section title="Staff performance" actions={<ExportBtn title="Staff performance" range={range} rows={data.rows} columns={[{ key: 'name', label: 'Staff' }, { key: 'role', label: 'Role' }, { key: 'bookings', label: 'Bookings', number: true }, { key: 'checkins', label: 'Check-ins', number: true }, { key: 'checkouts', label: 'Check-outs', number: true }, { key: 'rooms_cleaned', label: 'Rooms cleaned', number: true }, { key: 'days_present', label: 'Days present', number: true }]} />}>
      <DataTable rows={data.rows} dense columns={[{ key: 'name', label: 'Staff', render: r => <div><b>{r.name}</b><p className="text-xs text-ink-500">{titleCase(r.role)}</p></div> }, { key: 'bookings', label: 'Bookings', align: 'right' }, { key: 'checkins', label: 'Check-ins', align: 'right' }, { key: 'checkouts', label: 'Check-outs', align: 'right' }, { key: 'rooms_cleaned', label: 'Rooms cleaned', align: 'right' }, { key: 'days_present', label: 'Days present', align: 'right' }]} />
    </Section>
  )
}

export default function Reports() {
  const now = new Date()
  const [range, setRange] = useState({ from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) })
  const [tab, setTab] = useState('revenue')
  return (
    <div>
      <PageHeader title="Reports & analytics" subtitle="Revenue, occupancy, bookings, guests, GST, expenses and profit — export any report to Excel or PDF" />
      <div className="card p-3 mb-4"><DateRange from={range.from} to={range.to} onChange={setRange} /></div>
      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[
        { key: 'revenue', label: 'Revenue', icon: 'trendUp' }, { key: 'occupancy', label: 'Occupancy', icon: 'bed' }, { key: 'bookings', label: 'Bookings & cancellations', icon: 'calendar' },
        { key: 'movements', label: 'Check-in / out', icon: 'logIn' }, { key: 'payments', label: 'Payments', icon: 'wallet' }, { key: 'guests', label: 'Guests', icon: 'users' },
        { key: 'gst', label: 'GST', icon: 'percent' }, { key: 'expenses', label: 'Expenses', icon: 'cash' }, { key: 'pnl', label: 'P&L & cash flow', icon: 'chart' }, { key: 'staff', label: 'Staff', icon: 'user' },
      ]} />
      {tab === 'revenue' && <Revenue range={range} />}
      {tab === 'occupancy' && <Occupancy range={range} />}
      {tab === 'bookings' && <BookingsRep range={range} />}
      {tab === 'movements' && <Movements range={range} />}
      {tab === 'payments' && <Payments range={range} />}
      {tab === 'guests' && <GuestsRep range={range} />}
      {tab === 'gst' && <Gst range={range} />}
      {tab === 'expenses' && <Expenses range={range} />}
      {tab === 'pnl' && <Pnl range={range} />}
      {tab === 'staff' && <StaffRep range={range} />}
    </div>
  )
}
