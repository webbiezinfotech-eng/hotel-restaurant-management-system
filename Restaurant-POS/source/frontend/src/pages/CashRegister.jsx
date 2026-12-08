import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch } from '../core/hooks'
import { money, dateTime, time } from '../core/format'
import { PageHeader, Section, KeyVal, Modal, Field, Icon, DataTable, Pagination, EmptyState, Badge, Loading } from '../ui'

export default function CashRegister() {
  const { data: reg, loading, reload } = useFetch('/cash-register/current', null, { interval: 30000 })
  const [page, setPage] = useState(1)
  const hist = useFetch('/cash-register/history', { page })
  const [modal, setModal] = useState(null)
  const [f, setF] = useState({})

  const act = async (url, body, msg) => {
    try { const r = await api.post(url, body); toast.success(r.data.message || msg); setModal(null); reload(); hist.reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const diff = reg && f.counted_cash !== undefined && f.counted_cash !== '' ? (+f.counted_cash - reg.expected_cash) : null

  return (
    <div>
      <PageHeader title="Cash register" subtitle="Open the drawer with a float, record cash in/out, and close with a counted total"
        actions={reg ? <>
          <button className="btn-secondary" onClick={() => { setF({ type: 'in', amount: '', reason: '' }); setModal('move') }}><Icon name="plus" size={16} />Cash in / out</button>
          <button className="btn-dark" onClick={() => { setF({ counted_cash: '', note: '' }); setModal('close') }}><Icon name="lock" size={16} />Close register</button>
        </> : <button className="btn-primary" onClick={() => { setF({ opening_cash: '', note: '' }); setModal('open') }}><Icon name="key" size={16} />Open register</button>} />

      {loading && !reg ? <Loading /> : reg ? (
        <div className="grid lg:grid-cols-3 gap-5 mb-6">
          <div className="card-pad lg:col-span-1 bg-ink-950 text-white">
            <p className="text-xs text-ink-400 font-semibold">Expected cash in drawer</p>
            <p className="text-4xl font-extrabold tracking-tight mt-2">{money(reg.expected_cash)}</p>
            <p className="text-xs text-ink-400 mt-3">Opened {dateTime(reg.opened_at)} by {reg.opened_by_name}</p>
            <Badge tone="green" dot className="mt-3">Session open</Badge>
          </div>
          <Section title="Breakdown" className="lg:col-span-1">
            <div className="px-5 py-3 divide-y divide-ink-100">
              <KeyVal k="Opening float" v={money(reg.opening_cash)} />
              <KeyVal k="Cash sales / collections" v={<span className="text-emerald-700">+{money(reg.cash_sales)}</span>} />
              <KeyVal k="Cash added (pay-in)" v={<span className="text-emerald-700">+{money(reg.pay_in)}</span>} />
              <KeyVal k="Cash removed (pay-out)" v={<span className="text-red-600">−{money(reg.pay_out)}</span>} />
              <KeyVal k="Cash expenses" v={<span className="text-red-600">−{money(reg.cash_expenses)}</span>} />
              <KeyVal k="Expected" v={money(reg.expected_cash)} strong />
            </div>
          </Section>
          <Section title="Drawer movements" className="lg:col-span-1">
            <div className="max-h-[280px] overflow-y-auto divide-y divide-ink-100">
              {reg.movements?.length ? reg.movements.map(m => (
                <div key={m.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                  <div><p className="font-medium text-ink-800">{m.reason}</p><p className="text-xs text-ink-400">{time(m.created_at)} · {m.user_name}</p></div>
                  <b className={m.type === 'in' ? 'text-emerald-700' : 'text-red-600'}>{m.type === 'in' ? '+' : '−'}{money(m.amount)}</b>
                </div>
              )) : <EmptyState compact icon="cash" title="No movements" />}
            </div>
          </Section>
        </div>
      ) : (
        <div className="card mb-6"><EmptyState icon="cash" title="Register is closed" message="Open the register at the start of the day with the cash already in the drawer (float)." action={<button className="btn-primary" onClick={() => { setF({ opening_cash: '' }); setModal('open') }}>Open register</button>} /></div>
      )}

      <Section title="Closed sessions">
        <DataTable loading={hist.loading} rows={hist.data || []} columns={[
          { key: 'opened_at', label: 'Opened', render: r => <div><p className="font-medium">{dateTime(r.opened_at)}</p><p className="text-xs text-ink-400">{r.opened_by_name}</p></div> },
          { key: 'closed_at', label: 'Closed', render: r => <div><p className="font-medium">{dateTime(r.closed_at)}</p><p className="text-xs text-ink-400">{r.closed_by_name}</p></div> },
          { key: 'opening_cash', label: 'Opening', align: 'right', render: r => money(r.opening_cash) },
          { key: 'cash_sales', label: 'Cash sales', align: 'right', render: r => money(r.cash_sales) },
          { key: 'expected_cash', label: 'Expected', align: 'right', render: r => money(r.expected_cash) },
          { key: 'counted_cash', label: 'Counted', align: 'right', render: r => <b>{money(r.counted_cash)}</b> },
          { key: 'difference', label: 'Difference', align: 'right', render: r => <span className={`font-bold ${+r.difference === 0 ? 'text-ink-500' : +r.difference > 0 ? 'text-emerald-700' : 'text-red-600'}`}>{+r.difference > 0 ? '+' : ''}{money(r.difference)}</span> },
        ]} />
        <Pagination meta={hist.meta} onPage={setPage} />
      </Section>

      <Modal open={modal === 'open'} onClose={() => setModal(null)} title="Open cash register" size="sm"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-primary" onClick={() => act('/cash-register/open', f)}>Open</button></>}>
        <div className="space-y-4">
          <Field label="Opening cash (float)" hint="Cash already in the drawer"><input type="number" autoFocus className="input text-lg" value={f.opening_cash ?? ''} onChange={e => setF({ ...f, opening_cash: e.target.value })} /></Field>
          <Field label="Note"><input className="input" value={f.note || ''} onChange={e => setF({ ...f, note: e.target.value })} /></Field>
        </div>
      </Modal>
      <Modal open={modal === 'move'} onClose={() => setModal(null)} title="Cash in / out" size="sm"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-primary" onClick={() => act('/cash-register/movement', f)}>Save</button></>}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {[['in', 'Cash in', 'arrowDown'], ['out', 'Cash out', 'arrowUp']].map(([k, l, ic]) => (
              <button key={k} onClick={() => setF({ ...f, type: k })} className={`h-11 rounded-lg border font-semibold text-sm flex items-center justify-center gap-2 ${f.type === k ? 'border-ink-900 bg-ink-900 text-white' : 'border-ink-200'}`}><Icon name={ic} size={15} />{l}</button>
            ))}
          </div>
          <Field label="Amount"><input type="number" autoFocus className="input" value={f.amount || ''} onChange={e => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Reason"><input className="input" value={f.reason || ''} onChange={e => setF({ ...f, reason: e.target.value })} placeholder="e.g. Change from bank / Petty cash" /></Field>
        </div>
      </Modal>
      <Modal open={modal === 'close'} onClose={() => setModal(null)} title="Close register" size="sm"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-dark" onClick={() => act('/cash-register/close', f)}>Close register</button></>}>
        {reg && <div className="space-y-4">
          <div className="flex justify-between bg-ink-50 rounded-lg px-3 py-2.5"><span className="text-sm text-ink-600">Expected</span><b>{money(reg.expected_cash)}</b></div>
          <Field label="Counted cash" hint="Count the notes and coins in the drawer"><input type="number" autoFocus className="input text-lg" value={f.counted_cash ?? ''} onChange={e => setF({ ...f, counted_cash: e.target.value })} /></Field>
          {diff !== null && <div className={`text-sm font-bold ${diff === 0 ? 'text-emerald-700' : diff > 0 ? 'text-sky-700' : 'text-red-600'}`}>{diff === 0 ? 'Drawer matches exactly.' : diff > 0 ? `Excess of ${money(diff)}` : `Short by ${money(-diff)}`}</div>}
          <Field label="Note"><input className="input" value={f.note || ''} onChange={e => setF({ ...f, note: e.target.value })} /></Field>
        </div>}
      </Modal>
    </div>
  )
}
