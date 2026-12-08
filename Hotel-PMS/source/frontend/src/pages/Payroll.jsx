import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch } from '../core/hooks'
import { useBrand } from '../core/brand'
import { APP } from '../app/product'
import { money, thisMonth, monthLabel, date, today } from '../core/format'
import { exportExcel } from '../core/exporter'
import { PageHeader, DataTable, StatCard, Modal, Field, Icon, StatusBadge, Avatar, InfoBanner, confirm, RowActions } from '../ui'

export default function Payroll() {
  const brand = useBrand()
  const [m, setM] = useState(thisMonth())
  const { data, loading, reload } = useFetch('/salaries', { month: m })
  const [edit, setEdit] = useState(null)
  const [pay, setPay] = useState(null)

  const generate = async () => {
    try { const r = await api.post('/salaries/generate', { month: m }); toast.success(r.data.message); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const saveEdit = async () => {
    try { const r = await api.put(`/salaries/${edit.id}`, edit); toast.success(r.data.message); setEdit(null); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const doPay = async () => {
    try { const r = await api.post(`/salaries/${pay.id}/pay`, pay); toast.success(r.data.message); setPay(null); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const remove = async s => {
    if (!(await confirm({ title: 'Remove salary record?', message: `${s.name} — ${monthLabel(s.month)}`, danger: true, confirmText: 'Remove' }))) return
    try { await api.delete(`/salaries/${s.id}`); toast.success('Removed'); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const net = e => Math.max(0, (+e.base_amount || 0) + (+e.bonus || 0) - (+e.deductions || 0) - (+e.advance || 0))

  return (
    <div>
      <PageHeader title="Payroll" subtitle="Monthly salary sheet prepared from attendance. Paying a salary adds it to expenses automatically."
        actions={<>
          <input type="month" className="input w-auto" value={m} onChange={e => setM(e.target.value)} />
          <button className="btn-secondary" onClick={() => exportExcel({
            title: `Payroll ${monthLabel(m)}`, rows: data?.rows || [], business: brand.business_name,
            columns: [{ key: 'name', label: 'Staff' }, { key: 'designation', label: 'Designation' }, { key: 'present_days', label: 'Present', number: true }, { key: 'absent_days', label: 'Absent', number: true }, { key: 'base_amount', label: 'Base', money: true }, { key: 'bonus', label: 'Bonus', money: true }, { key: 'deductions', label: 'Deductions', money: true }, { key: 'advance', label: 'Advance', money: true }, { key: 'net_amount', label: 'Net', money: true }, { key: 'status', label: 'Status' }],
          })}><Icon name="download" size={16} />Excel</button>
          <button className="btn-primary" onClick={generate}><Icon name="sparkles" size={16} />Prepare salary sheet</button>
        </>} />
      {data?.missing > 0 && <div className="mb-4"><InfoBanner action={<button className="btn-sm btn-dark" onClick={generate}>Prepare now</button>}>{data.missing} staff member(s) with a salary don't have a record for {monthLabel(m)} yet.</InfoBanner></div>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
        <StatCard label="Total payable" value={money(data?.totals?.net)} icon="wallet" />
        <StatCard label="Paid" value={money(data?.totals?.paid)} icon="checkCircle" tone="green" />
        <StatCard label="Pending" value={money(data?.totals?.pending)} icon="clock" tone="amber" />
      </div>
      <div className="card">
        <DataTable loading={loading} rows={data?.rows || []} columns={[
          { key: 'name', label: 'Staff', render: s => <div className="flex items-center gap-3"><Avatar name={s.name} /><div><p className="font-semibold text-ink-900">{s.name}</p><p className="text-xs text-ink-500">{s.designation || APP.roleLabel(s.role)}</p></div></div> },
          { key: 'days', label: 'Present / Absent', render: s => <span className="text-xs"><b className="text-emerald-700">{+s.present_days}</b> / <b className="text-red-600">{+s.absent_days}</b> <span className="text-ink-400">of {+s.working_days}</span></span> },
          { key: 'base_amount', label: 'Base', align: 'right', render: s => money(s.base_amount) },
          { key: 'bonus', label: 'Bonus', align: 'right', render: s => +s.bonus ? <span className="text-emerald-700">+{money(s.bonus)}</span> : '—' },
          { key: 'ded', label: 'Deductions', align: 'right', render: s => (+s.deductions + +s.advance) ? <span className="text-red-600">−{money(+s.deductions + +s.advance)}</span> : '—' },
          { key: 'net_amount', label: 'Net pay', align: 'right', render: s => <b>{money(s.net_amount)}</b> },
          { key: 'status', label: 'Status', render: s => <div><StatusBadge status={s.status} map={{ paid: ['green', 'Paid'], pending: ['amber', 'Pending'] }} />{s.paid_on && <p className="text-[11px] text-ink-400 mt-1">{date(s.paid_on)} · {s.payment_mode}</p>}</div> },
          { key: '_a', label: '', align: 'right', render: s => s.status === 'paid' ? null : (
            <div className="flex justify-end gap-1">
              <button className="btn-success btn-xs" onClick={() => setPay({ ...s, payment_mode: 'bank', paid_on: today() })}>Pay</button>
              <RowActions items={[{ label: 'Adjust amounts', icon: 'edit', onClick: () => setEdit({ ...s }) }, { label: 'Remove', icon: 'trash', danger: true, onClick: () => remove(s) }]} />
            </div>
          ) },
        ]} empty={<div className="py-12 text-center text-sm text-ink-500">No salary records for {monthLabel(m)}. Click <b>Prepare salary sheet</b>.</div>} />
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Adjust salary · ${edit?.name}`} size="sm"
        footer={<><button className="btn-secondary" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary" onClick={saveEdit}>Save</button></>}>
        {edit && <div className="grid grid-cols-2 gap-3">
          {[['base_amount', 'Base amount'], ['bonus', 'Bonus / incentive'], ['deductions', 'Deductions'], ['advance', 'Advance recovered']].map(([k, l]) => (
            <Field key={k} label={l}><input type="number" className="input" value={edit[k]} onChange={e => setEdit({ ...edit, [k]: e.target.value })} /></Field>
          ))}
          <Field label="Note" className="col-span-2"><input className="input" value={edit.note || ''} onChange={e => setEdit({ ...edit, note: e.target.value })} /></Field>
          <div className="col-span-2 flex justify-between items-center bg-ink-50 rounded-lg px-3 py-2.5"><span className="text-sm text-ink-600">Net pay</span><b className="text-lg">{money(net(edit))}</b></div>
        </div>}
      </Modal>

      <Modal open={!!pay} onClose={() => setPay(null)} title={`Pay salary · ${pay?.name}`} size="sm"
        footer={<><button className="btn-secondary" onClick={() => setPay(null)}>Cancel</button><button className="btn-success" onClick={doPay}>Confirm payment</button></>}>
        {pay && <div className="space-y-4">
          <div className="text-center py-2"><p className="text-xs text-ink-500">Net pay for {monthLabel(pay.month)}</p><p className="text-3xl font-extrabold">{money(pay.net_amount)}</p></div>
          <Field label="Paid via"><select className="input" value={pay.payment_mode} onChange={e => setPay({ ...pay, payment_mode: e.target.value })}>
            {['bank', 'cash', 'upi', 'other'].map(x => <option key={x} value={x}>{x.toUpperCase()}</option>)}</select></Field>
          <Field label="Payment date"><input type="date" className="input" value={pay.paid_on} onChange={e => setPay({ ...pay, paid_on: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  )
}
