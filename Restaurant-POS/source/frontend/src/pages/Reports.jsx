import { useState } from 'react'
import { useFetch } from '../core/hooks'
import { useBrand } from '../core/brand'
import { money, money0, date, dateTime, monthLabel, titleCase, ymd, qty as fq } from '../core/format'
import { exportExcel, exportPdf } from '../core/exporter'
import { PageHeader, Tabs, DateRange, Section, DataTable, Loading, StatCard, Icon, Segmented, Badge, KeyVal, Dropdown } from '../ui'
import { TrendChart, DonutChart, HBarList } from '../ui/Charts'

const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' }

function ExportBtn({ title, columns, rows, summary, range }) {
  const brand = useBrand()
  const sub = `Period: ${date(range.from)} – ${date(range.to)}`
  const go = kind => (kind === 'pdf' ? exportPdf : exportExcel)({ title, subtitle: sub, columns, rows, summary, business: brand.business_name, filename: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${range.from}-${range.to}` })
  return <Dropdown trigger={<button className="btn-secondary btn-sm"><Icon name="download" size={14} />Export</button>} items={[{ label: 'Excel (.xlsx)', icon: 'download', onClick: () => go('xlsx') }, { label: 'PDF', icon: 'printer', onClick: () => go('pdf') }]} />
}

const tfoot = cells => <tfoot><tr className="bg-ink-50 font-bold">{cells.map((c, i) => <td key={i} className={`px-4 py-3 ${i ? 'text-right tabular-nums' : ''}`}>{c}</td>)}</tr></tfoot>

function Sales({ range }) {
  const [group, setGroup] = useState('day')
  const { data, loading } = useFetch('/reports/sales', { ...range, group })
  if (!data) return <Loading />
  const t = data.totals
  const cols = [{ key: 'period', label: group === 'day' ? 'Date' : 'Month' }, { key: 'bills', label: 'Bills', number: true }, { key: 'gross', label: 'Gross', money: true }, { key: 'discount', label: 'Discount', money: true }, { key: 'charges', label: 'Charges', money: true }, { key: 'tax', label: 'GST', money: true }, { key: 'refunds', label: 'Refunds', money: true }, { key: 'net', label: 'Net sales', money: true }, { key: 'due', label: 'Due', money: true }]
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard label="Net sales" value={money0(t.net)} icon="trendUp" tone="brand" />
        <StatCard label="Bills" value={t.bills} icon="receipt" hint={`Avg ${money0(t.avg_bill)}`} />
        <StatCard label="Discounts given" value={money0(t.discount)} icon="tag" tone="amber" />
        <StatCard label="GST collected" value={money0(t.tax)} icon="percent" tone="violet" />
        <StatCard label="Cancelled bills" value={t.cancelled?.count || 0} icon="ban" tone="red" hint={money0(t.cancelled?.amount)} />
      </div>
      <Section title="Sales trend" actions={<Segmented size="sm" value={group} onChange={setGroup} options={[{ value: 'day', label: 'Daily' }, { value: 'month', label: 'Monthly' }]} />}>
        <div className="p-4"><TrendChart type={group === 'day' && data.rows.length > 20 ? 'area' : 'bar'} data={data.rows.map(r => ({ label: group === 'day' ? r.period.slice(8) : monthLabel(r.period).slice(0, 3), tip: group === 'day' ? date(r.period) : monthLabel(r.period), value: +r.net }))} series={['Net sales']} /></div>
      </Section>
      <Section title={group === 'day' ? 'Daily sales report' : 'Monthly sales report'} actions={<ExportBtn title={group === 'day' ? 'Daily sales report' : 'Monthly sales report'} columns={cols} rows={data.rows} range={range} summary={[['Net sales', t.net], ['Bills', t.bills], ['GST', t.tax]]} />}>
        <DataTable rows={data.rows} rowKey="period" dense columns={[
          { key: 'period', label: group === 'day' ? 'Date' : 'Month', render: r => <b>{group === 'day' ? date(r.period) : monthLabel(r.period)}</b> },
          { key: 'bills', label: 'Bills', align: 'right' },
          { key: 'gross', label: 'Gross', align: 'right', render: r => money(r.gross) },
          { key: 'discount', label: 'Discount', align: 'right', render: r => money(r.discount) },
          { key: 'tax', label: 'GST', align: 'right', render: r => money(r.tax) },
          { key: 'refunds', label: 'Refunds', align: 'right', render: r => money(r.refunds) },
          { key: 'net', label: 'Net sales', align: 'right', render: r => <b>{money(r.net)}</b> },
        ]} footer={data.rows.length > 0 && tfoot(['Total', t.bills, money(t.gross), money(t.discount), money(t.tax), money(t.refunds), money(t.net)])} />
      </Section>
    </div>
  )
}

function Items({ range }) {
  const { data, loading } = useFetch('/reports/items', range)
  const { data: cats } = useFetch('/reports/categories', range)
  if (!data) return <Loading />
  const cols = [{ key: 'name', label: 'Item' }, { key: 'category_name', label: 'Category' }, { key: 'qty', label: 'Qty sold', number: true }, { key: 'orders', label: 'Orders', number: true }, { key: 'revenue', label: 'Revenue', money: true }, { key: 'share', label: 'Share %', number: true }]
  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-2 gap-5">
        <Section title="Category-wise sales" actions={cats && <ExportBtn title="Category-wise sales" range={range} rows={cats.rows} columns={[{ key: 'category', label: 'Category' }, { key: 'items', label: 'Items', number: true }, { key: 'qty', label: 'Qty', number: true }, { key: 'revenue', label: 'Revenue', money: true }, { key: 'share', label: 'Share %', number: true }]} />}>
          <div className="p-5"><DonutChart data={(cats?.rows || []).slice(0, 8).map(c => ({ label: c.category, value: +c.revenue }))} centerLabel="Food sales" /></div>
        </Section>
        <Section title="Top 10 by revenue"><div className="p-5"><HBarList data={data.rows.slice(0, 10).map(r => ({ label: r.name, value: +r.revenue, sub: `${fq(r.qty)} sold` }))} format={money0} /></div></Section>
      </div>
      <Section title="Item-wise sales" subtitle={`${data.rows.length} items · ${money(data.total)}`} actions={<ExportBtn title="Item-wise sales" columns={cols} rows={data.rows} range={range} summary={[['Total', data.total]]} />}>
        <DataTable rows={data.rows} rowKey="name" dense columns={[
          { key: 'name', label: 'Item', render: r => <b>{r.name}</b> },
          { key: 'category_name', label: 'Category', render: r => <span className="text-ink-500">{r.category_name}</span> },
          { key: 'qty', label: 'Qty', align: 'right', render: r => fq(r.qty) },
          { key: 'orders', label: 'Orders', align: 'right' },
          { key: 'revenue', label: 'Revenue', align: 'right', render: r => <b>{money(r.revenue)}</b> },
          { key: 'share', label: 'Share', align: 'right', render: r => `${r.share}%` },
        ]} />
      </Section>
    </div>
  )
}

function Payments({ range }) {
  const { data, loading } = useFetch('/reports/payments', range)
  if (!data) return <Loading />
  const total = data.rows.reduce((a, r) => a + +r.net, 0)
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Section title="Payment-mode split"><div className="p-5"><DonutChart data={data.rows.map(r => ({ label: titleCase(r.mode), value: +r.net }))} centerLabel="Collected" /></div></Section>
      <Section title="Payment-wise report" actions={<ExportBtn title="Payment-wise report" range={range} rows={data.rows} columns={[{ key: 'mode', label: 'Mode' }, { key: 'count', label: 'Transactions', number: true }, { key: 'received', label: 'Received', money: true }, { key: 'refunded', label: 'Refunded', money: true }, { key: 'net', label: 'Net', money: true }]} />}>
        <DataTable rows={data.rows} rowKey="mode" columns={[
          { key: 'mode', label: 'Mode', render: r => <b>{titleCase(r.mode)}</b> }, { key: 'count', label: 'Txns', align: 'right' },
          { key: 'received', label: 'Received', align: 'right', render: r => money(r.received) }, { key: 'refunded', label: 'Refunded', align: 'right', render: r => money(r.refunded) },
          { key: 'net', label: 'Net', align: 'right', render: r => <b>{money(r.net)}</b> },
        ]} footer={tfoot(['Total', '', '', '', money(total)])} />
        <div className="px-5 py-3 border-t border-ink-100 text-sm flex justify-between"><span className="text-ink-500">Outstanding (all time): {data.outstanding.bills} bills</span><b className="text-red-600">{money(data.outstanding.amount)}</b></div>
      </Section>
    </div>
  )
}

function Gst({ range }) {
  const { data, loading } = useFetch('/reports/gst', range)
  if (!data) return <Loading />
  const t = data.totals
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Taxable value" value={money0(t.taxable)} icon="receipt" />
        <StatCard label="CGST" value={money(t.cgst)} icon="percent" tone="violet" />
        <StatCard label="SGST" value={money(t.sgst)} icon="percent" tone="violet" />
        <StatCard label="Total GST" value={money(t.tax)} icon="percent" tone="brand" hint={data.gstin ? `GSTIN ${data.gstin}` : ''} />
      </div>
      <Section title="GST summary (day-wise)" actions={<ExportBtn title="GST report" range={range} rows={data.rows} columns={[{ key: 'date', label: 'Date' }, { key: 'tax_rate', label: 'Rate %', number: true }, { key: 'bills', label: 'Bills', number: true }, { key: 'taxable', label: 'Taxable', money: true }, { key: 'cgst', label: 'CGST', money: true }, { key: 'sgst', label: 'SGST', money: true }, { key: 'tax', label: 'Total GST', money: true }, { key: 'total', label: 'Invoice value', money: true }]} summary={[['Taxable', t.taxable], ['CGST', t.cgst], ['SGST', t.sgst], ['Total GST', t.tax]]} />}>
        <DataTable rows={data.rows} rowKey="date" dense columns={[
          { key: 'date', label: 'Date', render: r => date(r.date) }, { key: 'tax_rate', label: 'Rate', render: r => `${+r.tax_rate}%` }, { key: 'bills', label: 'Bills', align: 'right' },
          { key: 'taxable', label: 'Taxable', align: 'right', render: r => money(r.taxable) }, { key: 'cgst', label: 'CGST', align: 'right', render: r => money(r.cgst) },
          { key: 'sgst', label: 'SGST', align: 'right', render: r => money(r.sgst) }, { key: 'tax', label: 'GST', align: 'right', render: r => <b>{money(r.tax)}</b> },
          { key: 'total', label: 'Invoice value', align: 'right', render: r => money(r.total) },
        ]} footer={data.rows.length > 0 && tfoot(['Total', '', t.bills, money(t.taxable), money(t.cgst), money(t.sgst), money(t.tax), money(t.total)])} />
      </Section>
      <Section title="Invoice register" subtitle="Bill-wise list for your accountant / GSTR-1" actions={<ExportBtn title="Invoice register" range={range} rows={data.bills} columns={[{ key: 'bill_no', label: 'Invoice' }, { key: 'created_at', label: 'Date' }, { key: 'customer_name', label: 'Customer' }, { key: 'taxable_amount', label: 'Taxable', money: true }, { key: 'tax_rate', label: 'Rate', number: true }, { key: 'cgst', label: 'CGST', money: true }, { key: 'sgst', label: 'SGST', money: true }, { key: 'grand_total', label: 'Total', money: true }]} />}>
        <p className="px-5 py-3 text-sm text-ink-500">{data.bills.length} invoices in this period — export to Excel to share with your CA.</p>
      </Section>
    </div>
  )
}

function Expenses({ range }) {
  const { data, loading } = useFetch('/reports/expenses', range)
  if (!data) return <Loading />
  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-2 gap-5">
        <Section title="Expenses by category"><div className="p-5"><DonutChart data={data.rows.map(r => ({ label: r.category, value: +r.amount }))} centerLabel="Spent" /></div></Section>
        <Section title="Category summary" actions={<ExportBtn title="Expense summary" range={range} rows={data.rows} columns={[{ key: 'category', label: 'Category' }, { key: 'count', label: 'Entries', number: true }, { key: 'amount', label: 'Amount', money: true }]} summary={[['Total', data.total]]} />}>
          <DataTable rows={data.rows} rowKey="category" dense columns={[{ key: 'category', label: 'Category', render: r => <b>{r.category}</b> }, { key: 'count', label: 'Entries', align: 'right' }, { key: 'amount', label: 'Amount', align: 'right', render: r => money(r.amount) }]} footer={tfoot(['Total', '', money(data.total)])} />
        </Section>
      </div>
      <Section title="Expense register" actions={<ExportBtn title="Expense register" range={range} rows={data.list} columns={[{ key: 'expense_date', label: 'Date' }, { key: 'title', label: 'Expense' }, { key: 'category_name', label: 'Category' }, { key: 'paid_to', label: 'Paid to' }, { key: 'payment_mode', label: 'Mode' }, { key: 'amount', label: 'Amount', money: true }]} />}>
        <DataTable rows={data.list} dense columns={[{ key: 'expense_date', label: 'Date', render: r => date(r.expense_date) }, { key: 'title', label: 'Expense' }, { key: 'category_name', label: 'Category', render: r => <Badge>{r.category_name}</Badge> }, { key: 'payment_mode', label: 'Mode', render: r => r.payment_mode.toUpperCase() }, { key: 'amount', label: 'Amount', align: 'right', render: r => money(r.amount) }]} />
      </Section>
    </div>
  )
}

function Pnl({ range }) {
  const { data: d, loading } = useFetch('/reports/pnl', range)
  if (!d) return <Loading />
  const rows = [['Sales (excl. GST)', d.revenue, 'strong'], ['Raw material purchases', -d.cogs], ['Gross profit', d.gross_profit, 'strong'], ...d.expenses.filter(e => e.category !== 'Raw Material Purchase').map(e => [e.category, -e.amount]), ['Net profit', d.net_profit, 'total']]
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Revenue (ex-GST)" value={money0(d.revenue)} icon="trendUp" tone="brand" hint={`${d.bills} bills`} />
        <StatCard label="Total expenses" value={money0(d.total_expenses)} icon="wallet" tone="red" />
        <StatCard label="Net profit" value={money0(d.net_profit)} icon="sparkles" tone={d.net_profit >= 0 ? 'green' : 'red'} hint={`${d.margin}% margin`} />
        <StatCard label="Stock wastage" value={money0(d.wastage)} icon="trash" tone="amber" />
      </div>
      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-5">
        <Section title="Profit & loss statement" actions={<ExportBtn title="Profit and loss" range={range} rows={rows.map(([k, v]) => ({ k, v }))} columns={[{ key: 'k', label: 'Particulars' }, { key: 'v', label: 'Amount', money: true }]} summary={[['GST collected (payable)', d.gst_collected], ['Receivables', d.receivables], ['Payables', d.payables]]} />}>
          <div className="px-5 py-3">
            {rows.map(([k, v, s], i) => (
              <div key={i} className={`flex justify-between py-2 text-sm ${s === 'total' ? 'border-t-2 border-ink-900 mt-2 pt-3 text-base' : s ? 'border-t border-ink-200 mt-1' : ''}`}>
                <span className={s ? 'font-bold text-ink-900' : 'text-ink-600 pl-3'}>{k}</span>
                <span className={`tabular-nums ${s ? 'font-extrabold' : ''} ${v < 0 ? 'text-red-600' : ''} ${s === 'total' ? (v >= 0 ? 'text-emerald-700' : 'text-red-600') : ''}`}>{v < 0 ? `(${money(-v)})` : money(v)}</span>
              </div>
            ))}
            <div className="mt-4 rounded-lg bg-ink-50 p-3 text-xs space-y-1">
              <KeyVal k="GST collected (to be paid to govt.)" v={money(d.gst_collected)} />
              <KeyVal k="Money customers owe you" v={money(d.receivables)} />
              <KeyVal k="Money you owe suppliers" v={money(d.payables)} />
            </div>
          </div>
        </Section>
        <Section title="Month by month">
          <div className="p-4"><TrendChart type="bar" data={d.monthly.map(m => ({ label: monthLabel(m.month).slice(0, 3), tip: monthLabel(m.month), value: m.revenue, value2: m.expenses }))} series={['Revenue', 'Expenses']} /></div>
          <DataTable rows={d.monthly} rowKey="month" dense columns={[{ key: 'month', label: 'Month', render: m => monthLabel(m.month) }, { key: 'revenue', label: 'Revenue', align: 'right', render: m => money(m.revenue) }, { key: 'expenses', label: 'Expenses', align: 'right', render: m => money(m.expenses) }, { key: 'profit', label: 'Profit', align: 'right', render: m => <b className={m.profit < 0 ? 'text-red-600' : 'text-emerald-700'}>{money(m.profit)}</b> }]} />
        </Section>
      </div>
    </div>
  )
}

function Insights({ range }) {
  const { data: h, loading } = useFetch('/reports/hourly', range)
  const { data: s } = useFetch('/reports/staff', range)
  const { data: c } = useFetch('/reports/cancellations', range)
  if (!h) return <Loading />
  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
        <Section title="Peak hours" subtitle="Bills by hour of day"><div className="p-4"><TrendChart type="bar" data={h.hours.filter(x => x.hour >= 8).map(x => ({ label: `${x.hour % 12 || 12}${x.hour < 12 ? 'a' : 'p'}`, tip: `${x.hour}:00 – ${x.hour + 1}:00 · ${x.bills} bills`, value: x.sales }))} series={['Sales']} /></div></Section>
        <Section title="Order types"><div className="p-5"><DonutChart data={h.types.map(t => ({ label: `${TYPE[t.order_type]} (${t.bills})`, value: +t.sales }))} /></div></Section>
      </div>
      <Section title="Staff-wise sales" subtitle="By waiter assigned to the order" actions={s && <ExportBtn title="Staff sales" range={range} rows={s.rows} columns={[{ key: 'name', label: 'Staff' }, { key: 'bills', label: 'Bills', number: true }, { key: 'guests', label: 'Guests', number: true }, { key: 'sales', label: 'Sales', money: true }, { key: 'avg_bill', label: 'Avg bill', money: true }]} />}>
        <DataTable rows={s?.rows || []} dense columns={[{ key: 'name', label: 'Staff', render: r => <b>{r.name}</b> }, { key: 'bills', label: 'Bills', align: 'right' }, { key: 'guests', label: 'Guests', align: 'right' }, { key: 'sales', label: 'Sales', align: 'right', render: r => money(r.sales) }, { key: 'avg_bill', label: 'Avg bill', align: 'right', render: r => money(r.avg_bill) }]} />
      </Section>
      <div className="grid lg:grid-cols-2 gap-5">
        <Section title={`Cancelled bills (${c?.bills?.length || 0})`}>
          <DataTable rows={c?.bills || []} rowKey="bill_no" dense columns={[{ key: 'bill_no', label: 'Bill' }, { key: 'cancel_reason', label: 'Reason' }, { key: 'by_name', label: 'By' }, { key: 'grand_total', label: 'Amount', align: 'right', render: r => money(r.grand_total) }]} />
        </Section>
        <Section title={`Item cancellations (${c?.items?.length || 0})`}>
          <DataTable rows={(c?.items || []).slice(0, 30)} dense columns={[{ key: 'name', label: 'Item', render: r => `${+r.qty}× ${r.name}` }, { key: 'order_no', label: 'Order' }, { key: 'cancel_reason', label: 'Reason' }, { key: 'line_total', label: 'Value', align: 'right', render: r => money(r.line_total) }]} />
        </Section>
      </div>
    </div>
  )
}

export default function Reports() {
  const now = new Date()
  const [range, setRange] = useState({ from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) })
  const [tab, setTab] = useState('sales')
  return (
    <div>
      <PageHeader title="Reports & analytics" subtitle="Sales, items, payments, GST, expenses and profit — export any report to Excel or PDF" />
      <div className="card p-3 mb-4"><DateRange from={range.from} to={range.to} onChange={setRange} /></div>
      <Tabs value={tab} onChange={setTab} className="mb-5" tabs={[
        { key: 'sales', label: 'Sales', icon: 'trendUp' }, { key: 'items', label: 'Items & categories', icon: 'book' }, { key: 'payments', label: 'Payments', icon: 'card' },
        { key: 'gst', label: 'GST', icon: 'percent' }, { key: 'expenses', label: 'Expenses', icon: 'wallet' }, { key: 'pnl', label: 'Profit & loss', icon: 'chart' }, { key: 'insights', label: 'Staff, hours & cancellations', icon: 'sparkles' },
      ]} />
      {tab === 'sales' && <Sales range={range} />}
      {tab === 'items' && <Items range={range} />}
      {tab === 'payments' && <Payments range={range} />}
      {tab === 'gst' && <Gst range={range} />}
      {tab === 'expenses' && <Expenses range={range} />}
      {tab === 'pnl' && <Pnl range={range} />}
      {tab === 'insights' && <Insights range={range} />}
    </div>
  )
}
