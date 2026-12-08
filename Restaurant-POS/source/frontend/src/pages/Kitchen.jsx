import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { minutesSince, time } from '../core/format'
import { Icon, Loading, Modal, SearchBox, VegMark, Toggle } from '../ui'

const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' }
const NEXT = { new: ['preparing', 'Start cooking'], preparing: ['ready', 'Mark ready'], ready: ['served', 'Served'] }

function Availability({ open, onClose }) {
  const [q, setQ] = useState('')
  const dq = useDebounce(q, 200)
  const { data, reload } = useFetch(open ? '/menu-items' : null, { q: dq })
  const toggle = async it => { try { const r = await api.post(`/menu-items/${it.id}/toggle`); toast.success(r.data.message); reload() } catch (e) { toast.error(errMsg(e)) } }
  return (
    <Modal open={open} onClose={onClose} side title="Dish availability" subtitle="Turn off dishes that ran out — the POS and QR menu update instantly">
      <SearchBox value={q} onChange={setQ} className="mb-3" />
      <div className="divide-y divide-ink-100">
        {data?.map(it => (
          <div key={it.id} className="flex items-center gap-3 py-2.5">
            <VegMark type={it.food_type} />
            <span className={`flex-1 text-sm font-medium ${!+it.is_available ? 'text-ink-400' : ''}`}>{it.name}</span>
            <Toggle checked={!!+it.is_available} onChange={() => toggle(it)} />
          </div>
        ))}
      </div>
    </Modal>
  )
}

export default function Kitchen() {
  const { data, loading, reload } = useFetch('/kitchen', null, { interval: 8000 })
  const [filter, setFilter] = useState('all')
  const [, tick] = useState(0)
  const [avail, setAvail] = useState(false)
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30000); return () => clearInterval(t) }, [])

  const move = async (k, status) => {
    try { await api.post(`/kots/${k.id}/status`, { status }); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  if (loading && !data) return <Loading />
  const alertMin = data?.alert_minutes || 15
  const kots = (data?.kots || []).filter(k => filter === 'all' || k.status === filter)
  const count = s => (data?.kots || []).filter(k => k.status === s).length

  return (
    <div className="-mx-4 sm:-mx-6 -my-5 sm:-my-6 min-h-[calc(100vh-64px)] bg-ink-950 text-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Kitchen display</h1>
          <p className="text-xs text-ink-400">Auto-refreshes every few seconds · tickets turn red after {alertMin} min</p>
        </div>
        <div className="flex-1" />
        <div className="flex gap-4 text-sm">
          <span><b className="text-xl">{count('new') + count('preparing')}</b> <span className="text-ink-400">in queue</span></span>
          <span><b className="text-xl">{data?.avg_prep_minutes ?? '—'}</b> <span className="text-ink-400">avg min</span></span>
          <span><b className="text-xl">{data?.served_today ?? 0}</b> <span className="text-ink-400">served today</span></span>
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-white/10 gap-0.5">
          {[['all', `All ${data?.kots?.length || 0}`], ['new', `New ${count('new')}`], ['preparing', `Cooking ${count('preparing')}`], ['ready', `Ready ${count('ready')}`]].map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={`h-8 px-3 rounded-md text-[13px] font-semibold transition ${filter === k ? 'bg-white text-ink-900' : 'text-ink-300 hover:text-white'}`}>{l}</button>
          ))}
        </div>
        <button className="btn bg-white/10 hover:bg-white/15 text-white" onClick={() => setAvail(true)}><Icon name="ban" size={15} />Out of stock</button>
      </div>

      {!kots.length ? (
        <div className="flex flex-col items-center justify-center py-28 text-ink-400">
          <Icon name="chef" size={42} strokeWidth={1.25} />
          <p className="mt-3 font-semibold">No tickets right now</p>
          <p className="text-xs">New KOTs appear here automatically.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 items-start">
          {kots.map(k => {
            const mins = minutesSince(k.created_at)
            const late = mins >= alertMin && k.status !== 'ready'
            const head = k.status === 'ready' ? 'bg-emerald-600' : late ? 'bg-red-600' : k.status === 'preparing' ? 'bg-violet-600' : 'bg-sky-600'
            const nxt = NEXT[k.status]
            return (
              <div key={k.id} className="rounded-xl overflow-hidden bg-ink-900 ring-1 ring-white/10 flex flex-col">
                <div className={`${head} px-4 py-3 flex items-center justify-between`}>
                  <div>
                    <p className="text-lg font-extrabold leading-tight">{k.table_name ? `Table ${k.table_name}` : TYPE[k.order_type]}</p>
                    <p className="text-[11px] opacity-85">KOT #{k.kot_no} · {k.order_no}{k.waiter_name ? ` · ${k.waiter_name}` : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-extrabold tabular-nums leading-none">{mins}<span className="text-xs font-bold">m</span></p>
                    <p className="text-[10px] opacity-85">{time(k.created_at)}</p>
                  </div>
                </div>
                <div className="p-4 space-y-2.5 flex-1">
                  {k.items.map(i => (
                    <div key={i.id} className={`flex gap-3 ${i.status !== 'active' ? 'opacity-40 line-through' : ''}`}>
                      <span className="text-xl font-extrabold w-8 tabular-nums">{+i.qty}</span>
                      <div className="flex-1">
                        <p className="font-bold leading-tight">{i.name}{i.variant_name && <span className="text-ink-300 font-semibold"> · {i.variant_name}</span>}</p>
                        {i.addons?.length > 0 && <p className="text-xs text-ink-300">+ {i.addons.map(a => a.name).join(', ')}</p>}
                        {i.note && <p className="text-xs font-bold text-amber-300">» {i.note}</p>}
                      </div>
                      <span className={`w-2.5 h-2.5 rounded-sm mt-1.5 ${i.food_type === 'veg' ? 'bg-emerald-500' : i.food_type === 'egg' ? 'bg-amber-500' : 'bg-red-500'}`} />
                    </div>
                  ))}
                  {(k.note || k.order_note) && <p className="text-xs text-amber-300 border-t border-white/10 pt-2">Note: {k.note || k.order_note}</p>}
                </div>
                {nxt && (
                  <div className="p-3 pt-0 flex gap-2">
                    {k.status !== 'new' && <button className="btn bg-white/10 hover:bg-white/15 text-white px-3" title="Move back" onClick={() => move(k, k.status === 'ready' ? 'preparing' : 'new')}><Icon name="arrowLeft" size={15} /></button>}
                    <button onClick={() => move(k, nxt[0])} className={`btn flex-1 h-11 text-sm ${k.status === 'ready' ? 'bg-white text-ink-900 hover:bg-ink-100' : 'bg-white/90 text-ink-900 hover:bg-white'}`}>
                      <Icon name={k.status === 'new' ? 'flame' : 'check'} size={16} />{nxt[1]}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      <Availability open={avail} onClose={() => setAvail(false)} />
    </div>
  )
}
