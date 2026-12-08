import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import axios from 'axios'
import { API_BASE, fileUrl } from '../core/api'
import { applyBrandColor } from '../core/brand'
import { money, setCurrency } from '../core/format'
import { Icon, VegMark, Spinner } from '../ui'

/** Guest-facing QR menu. Uses its own axios instance (no staff token). */
const pub = axios.create({ timeout: 20000 })
pub.interceptors.request.use(c => ({ ...c, baseURL: API_BASE || '/backend' }))
const msg = e => e?.response?.data?.message || 'Could not connect. Please try again.'

function Sheet({ open, onClose, children, title }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-t-3xl max-h-[88vh] flex flex-col animate-in">
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-ink-100">
          <p className="font-bold text-lg">{title}</p>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-ink-100 flex items-center justify-center"><Icon name="x" size={16} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  )
}

export default function PublicMenu() {
  const { token } = useParams()
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')
  const [vegOnly, setVegOnly] = useState(false)
  const [cart, setCart] = useState([])
  const [pick, setPick] = useState(null)
  const [opt, setOpt] = useState({ variant: null, addons: [] })
  const [showCart, setShowCart] = useState(false)
  const [guest, setGuest] = useState({ name: '', phone: '', note: '' })
  const [placing, setPlacing] = useState(false)
  const [placed, setPlaced] = useState(null)
  const [current, setCurrent] = useState(null)
  const [fb, setFb] = useState(null)
  const [toast, setToast] = useState('')
  const lastUpdate = useRef(null)

  const load = () => pub.get(`/public/menu/${token}`).then(r => {
    const d = r.data.data
    if (lastUpdate.current && d.updated_at !== lastUpdate.current) flash('Menu updated')
    lastUpdate.current = d.updated_at
    setData(d)
    // drop cart lines that became unavailable
    setCart(c => c.filter(l => d.items.find(i => i.id === l.item.id && +i.is_available)))
  }).catch(e => setErr(msg(e)))
  const loadOrder = () => pub.get(`/public/order/${token}`).then(r => setCurrent(r.data.data)).catch(() => {})
  const flash = t => { setToast(t); setTimeout(() => setToast(''), 2500) }

  useEffect(() => {
    load(); loadOrder()
    const a = setInterval(() => { if (!document.hidden) load() }, 30000)
    const b = setInterval(() => { if (!document.hidden) loadOrder() }, 15000)
    return () => { clearInterval(a); clearInterval(b) }
  }, [token]) // eslint-disable-line
  useEffect(() => {
    if (!data) return
    applyBrandColor(data.business.brand_color || '#B5452A'); setCurrency(data.business.currency_symbol)
    document.title = `${data.business.name} · Menu`
  }, [data])

  const items = useMemo(() => {
    let l = data?.items || []
    if (cat !== 'all') l = l.filter(i => i.category_id === cat)
    if (vegOnly) l = l.filter(i => i.food_type === 'veg')
    if (q) l = (data?.items || []).filter(i => i.name.toLowerCase().includes(q.toLowerCase()) && (!vegOnly || i.food_type === 'veg'))
    return l
  }, [data, cat, q, vegOnly])
  const featured = (data?.items || []).filter(i => +i.is_featured && +i.is_available).slice(0, 8)

  const unit = (item, variant, addons) => (variant ? +variant.price : +item.price) + addons.reduce((a, x) => a + +x.price, 0)
  const add = (item, variant = null, addons = []) => {
    setCart(c => {
      const k = `${item.id}-${variant?.id || 0}-${addons.map(a => a.id).sort().join('.')}`
      const ex = c.find(l => l.k === k)
      return ex ? c.map(l => (l.k === k ? { ...l, qty: l.qty + 1 } : l)) : [...c, { k, item, variant, addons, qty: 1, price: unit(item, variant, addons) }]
    })
    flash(`${item.name} added`)
  }
  const tap = i => { if (i.variants.length || i.addons.length) { setOpt({ variant: i.variants[0] || null, addons: [] }); setPick(i) } else add(i) }
  const setQty = (k, n) => setCart(c => (n <= 0 ? c.filter(l => l.k !== k) : c.map(l => (l.k === k ? { ...l, qty: n } : l))))
  const countOf = id => cart.filter(l => l.item.id === id).reduce((a, l) => a + l.qty, 0)
  const total = cart.reduce((a, l) => a + l.price * l.qty, 0)
  const count = cart.reduce((a, l) => a + l.qty, 0)

  const place = async () => {
    setPlacing(true)
    try {
      const r = await pub.post(`/public/order/${token}`, { ...guest, items: cart.map(l => ({ item_id: l.item.id, variant_id: l.variant?.id, addon_ids: l.addons.map(a => a.id), qty: l.qty })) })
      setPlaced(r.data); setCart([]); setShowCart(false); loadOrder()
    } catch (e) { flash(msg(e)); load() } finally { setPlacing(false) }
  }
  const sendFb = async () => {
    try { await pub.post(`/public/feedback/${token}`, { ...fb, name: guest.name, phone: guest.phone }); setFb(null); flash('Thank you for your feedback!') } catch (e) { flash(msg(e)) }
  }

  if (err) return <div className="min-h-screen flex items-center justify-center p-8 text-center"><div><Icon name="qr" size={40} className="mx-auto text-ink-300" /><p className="mt-4 font-semibold">{err}</p></div></div>
  if (!data) return <div className="min-h-screen flex items-center justify-center"><Spinner size={28} /></div>
  const b = data.business
  const ST = { pending: 'Waiting for staff to confirm', new: 'Sent to kitchen', preparing: 'Being prepared', ready: 'Ready — on its way', served: 'Served' }

  return (
    <div className="min-h-screen bg-ink-50 pb-28">
      <header className="bg-ink-950 text-white px-5 pt-6 pb-5">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          {b.logo ? <img src={fileUrl(b.logo)} alt="" className="w-12 h-12 rounded-xl object-cover bg-white" /> : <div className="w-12 h-12 rounded-xl bg-brand-600 flex items-center justify-center font-display text-xl font-bold">{b.name?.[0]}</div>}
          <div className="flex-1 min-w-0">
            <p className="font-bold text-lg leading-tight truncate">{b.name}</p>
            <p className="text-xs text-ink-400">Table {data.table.name} · {data.table.area}</p>
          </div>
          <button onClick={() => setFb({ rating: 5, food_rating: 5, service_rating: 5, ambience_rating: 5, comment: '' })} className="text-xs font-semibold px-3 py-2 rounded-full bg-white/10"><Icon name="star" size={13} className="inline -mt-0.5" /> Feedback</button>
        </div>
        {b.welcome && <p className="max-w-lg mx-auto text-sm text-ink-300 mt-3">{b.welcome}</p>}
      </header>

      <div className="max-w-lg mx-auto">
        {current && current.items?.length > 0 && (
          <div className="mx-4 -mt-3 mb-2 rounded-2xl bg-white shadow-pop p-4">
            <div className="flex items-center justify-between"><p className="text-sm font-bold">Your table's order</p><span className="text-xs font-bold text-brand-700">{ST[current.status] || current.status}</span></div>
            <div className="mt-2 space-y-1">{current.items.map((i, k) => <div key={k} className="flex justify-between text-xs text-ink-600"><span>{+i.qty}× {i.name}{i.variant_name && ` (${i.variant_name})`}</span><span className="text-ink-400">{i.kot_status === 'pending' ? 'confirming' : i.kot_status}</span></div>)}</div>
            <p className="text-right text-sm font-bold mt-2">{money(current.subtotal)} <span className="text-[10px] text-ink-400 font-normal">+ taxes</span></p>
          </div>
        )}
        {placed && <div className="mx-4 mt-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900"><b>✓ {placed.message}</b></div>}

        <div className="sticky top-0 z-20 bg-ink-50/95 backdrop-blur px-4 pt-3 pb-2 space-y-2">
          <div className="flex gap-2">
            <div className="relative flex-1"><Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" /><input className="input h-11 pl-9 rounded-xl" placeholder="Search dishes" value={q} onChange={e => setQ(e.target.value)} /></div>
            <button onClick={() => setVegOnly(v => !v)} className={`h-11 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${vegOnly ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white border-ink-200'}`}><VegMark type="veg" />Veg</button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto scrollbar-none">
            <button onClick={() => setCat('all')} className={`chip shrink-0 ${cat === 'all' ? 'chip-active' : ''}`}>All</button>
            {data.categories.map(c => <button key={c.id} onClick={() => setCat(c.id)} className={`chip shrink-0 ${cat === c.id ? 'chip-active' : ''}`}>{c.name}</button>)}
          </div>
        </div>

        {cat === 'all' && !q && featured.length > 0 && (
          <div className="px-4 pt-2">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-400 mb-2">Chef's specials</p>
            <div className="flex gap-3 overflow-x-auto scrollbar-none pb-1">
              {featured.map(i => (
                <button key={i.id} onClick={() => tap(i)} className="shrink-0 w-36 text-left bg-white rounded-2xl shadow-card overflow-hidden">
                  <div className="h-20 bg-gradient-to-br from-brand-100 to-brand-200 flex items-center justify-center">{i.image ? <img src={fileUrl(i.image)} className="w-full h-full object-cover" alt="" /> : <span className="font-display text-3xl font-semibold text-brand-700/70">{i.name[0]}</span>}</div>
                  <div className="p-2.5"><p className="text-xs font-bold leading-tight line-clamp-2">{i.name}</p><p className="text-xs font-extrabold mt-1">{money(i.variants[0]?.price ?? i.price).replace('.00', '')}</p></div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="px-4 pt-3 space-y-2.5">
          {data.categories.filter(c => cat === 'all' || c.id === cat).map(c => {
            const its = items.filter(i => i.category_id === c.id)
            if (!its.length) return null
            return (
              <div key={c.id}>
                <p className="text-sm font-extrabold text-ink-900 pt-3 pb-2">{c.name}</p>
                <div className="space-y-2.5">
                  {its.map(i => {
                    const n = countOf(i.id)
                    const off = !+i.is_available
                    return (
                      <div key={i.id} className={`bg-white rounded-2xl shadow-card p-3.5 flex gap-3 ${off ? 'opacity-55' : ''}`}>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5"><VegMark type={i.food_type} />{+i.is_featured ? <span className="text-[10px] font-bold text-brand-700">★ SPECIAL</span> : null}</div>
                          <p className="font-bold text-[15px] leading-snug mt-1">{i.name}</p>
                          <p className="text-sm font-extrabold mt-0.5">{money(i.variants[0]?.price ?? i.price).replace('.00', '')}{i.variants.length > 1 && <span className="text-[11px] text-ink-400 font-semibold"> onwards</span>}</p>
                          {i.description && <p className="text-xs text-ink-500 mt-1 line-clamp-2">{i.description}</p>}
                        </div>
                        <div className={`w-28 shrink-0 flex flex-col items-center ${i.image ? '' : 'justify-center'}`}>
                          {i.image && <div className="w-28 h-24 rounded-xl bg-ink-100 overflow-hidden"><img src={fileUrl(i.image)} className="w-full h-full object-cover" alt="" /></div>}
                          <div className={i.image ? '-mt-4' : ''}>
                          {off ? <span className="inline-block px-3 py-1.5 rounded-lg bg-white shadow text-[11px] font-bold text-red-600">Sold out</span>
                            : !data.ordering_enabled ? null
                            : n > 0 && !i.variants.length && !i.addons.length ? (
                              <div className="flex items-center bg-brand-600 text-white rounded-lg shadow">
                                <button className="w-8 h-8 font-bold" onClick={() => { const l = cart.find(x => x.item.id === i.id); setQty(l.k, l.qty - 1) }}>−</button>
                                <span className="w-6 text-center text-sm font-bold">{n}</span>
                                <button className="w-8 h-8 font-bold" onClick={() => tap(i)}>+</button>
                              </div>
                            ) : <button onClick={() => tap(i)} className="px-5 h-8 rounded-lg bg-white shadow text-brand-700 text-sm font-extrabold border border-brand-200">{n ? `ADD · ${n}` : 'ADD'}</button>}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
          {!items.length && <p className="text-center text-sm text-ink-400 py-10">No dishes found</p>}
          <p className="text-center text-[11px] text-ink-400 py-6">Prices {b.prices_include_tax ? 'include' : 'exclude'} GST{b.gst_rate ? ` (${b.gst_rate}%)` : ''}. Menu updates live.</p>
        </div>
      </div>

      {count > 0 && (
        <div className="fixed bottom-0 inset-x-0 p-4 z-30">
          <button onClick={() => setShowCart(true)} className="max-w-lg mx-auto w-full h-14 rounded-2xl bg-brand-600 text-white flex items-center justify-between px-5 shadow-pop">
            <span className="text-sm font-bold">{count} item{count > 1 ? 's' : ''} · {money(total)}</span>
            <span className="font-extrabold flex items-center gap-1">View cart <Icon name="arrowRight" size={16} /></span>
          </button>
        </div>
      )}
      {toast && <div className="fixed top-4 inset-x-0 z-[60] flex justify-center"><span className="px-4 py-2 rounded-full bg-ink-900 text-white text-sm font-semibold shadow-pop animate-in">{toast}</span></div>}

      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.name}>
        {pick && <>
          {pick.variants.length > 0 && <><p className="label">Choose size</p><div className="space-y-2 mb-4">{pick.variants.map(v => (
            <label key={v.id} className={`flex items-center justify-between px-4 h-12 rounded-xl border cursor-pointer ${opt.variant?.id === v.id ? 'border-brand-600 bg-brand-50' : 'border-ink-200'}`}>
              <span className="flex items-center gap-2 font-semibold text-sm"><input type="radio" checked={opt.variant?.id === v.id} onChange={() => setOpt({ ...opt, variant: v })} />{v.name}</span><span className="font-bold">{money(v.price)}</span>
            </label>))}</div></>}
          {pick.addons.length > 0 && <><p className="label">Add extras</p><div className="space-y-2 mb-4">{pick.addons.map(a => {
            const on = opt.addons.some(x => x.id === a.id)
            return <label key={a.id} className={`flex items-center justify-between px-4 h-12 rounded-xl border cursor-pointer ${on ? 'border-brand-600 bg-brand-50' : 'border-ink-200'}`}>
              <span className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={on} onChange={() => setOpt({ ...opt, addons: on ? opt.addons.filter(x => x.id !== a.id) : [...opt.addons, a] })} />{a.name}</span><span className="text-sm">+{money(a.price)}</span>
            </label>
          })}</div></>}
          <button className="btn-primary btn-lg w-full rounded-xl" onClick={() => { add(pick, opt.variant, opt.addons); setPick(null) }}>Add to cart · {money(unit(pick, opt.variant, opt.addons))}</button>
        </>}
      </Sheet>

      <Sheet open={showCart} onClose={() => setShowCart(false)} title="Your order">
        <div className="divide-y divide-ink-100 mb-4">
          {cart.map(l => (
            <div key={l.k} className="flex items-center gap-3 py-3">
              <VegMark type={l.item.food_type} />
              <div className="flex-1 min-w-0"><p className="text-sm font-bold">{l.item.name}</p><p className="text-xs text-ink-500">{[l.variant?.name, ...l.addons.map(a => a.name)].filter(Boolean).join(' · ')}</p></div>
              <div className="flex items-center border border-ink-200 rounded-lg"><button className="w-8 h-8" onClick={() => setQty(l.k, l.qty - 1)}>−</button><span className="w-6 text-center text-sm font-bold">{l.qty}</span><button className="w-8 h-8" onClick={() => setQty(l.k, l.qty + 1)}>+</button></div>
              <span className="w-16 text-right text-sm font-bold">{money(l.price * l.qty)}</span>
            </div>
          ))}
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2"><input className="input h-11 rounded-xl" placeholder="Your name" value={guest.name} onChange={e => setGuest({ ...guest, name: e.target.value })} /><input className="input h-11 rounded-xl" inputMode="tel" placeholder="Phone (optional)" value={guest.phone} onChange={e => setGuest({ ...guest, phone: e.target.value })} /></div>
          <input className="input h-11 rounded-xl" placeholder="Cooking note (e.g. less spicy)" value={guest.note} onChange={e => setGuest({ ...guest, note: e.target.value })} />
          <div className="flex justify-between text-sm pt-1"><span className="text-ink-500">Item total</span><b>{money(total)}</b></div>
          <p className="text-[11px] text-ink-400">Taxes are added on the final bill. Pay at the counter or to your server.</p>
          <button className="btn-primary btn-lg w-full rounded-xl h-12" disabled={placing || !cart.length} onClick={place}>{placing ? 'Placing order…' : `Place order · ${money(total)}`}</button>
        </div>
      </Sheet>

      <Sheet open={!!fb} onClose={() => setFb(null)} title="How was your experience?">
        {fb && <div className="space-y-4">
          {[['rating', 'Overall'], ['food_rating', 'Food'], ['service_rating', 'Service'], ['ambience_rating', 'Ambience']].map(([k, l]) => (
            <div key={k} className="flex items-center justify-between"><span className="text-sm font-semibold">{l}</span>
              <div className="flex gap-1">{[1, 2, 3, 4, 5].map(n => <button key={n} onClick={() => setFb({ ...fb, [k]: n })} className={n <= fb[k] ? 'text-amber-500' : 'text-ink-200'}><Icon name="star" size={26} fill="currentColor" /></button>)}</div></div>
          ))}
          <textarea className="input rounded-xl" rows={3} placeholder="Anything we should know?" value={fb.comment} onChange={e => setFb({ ...fb, comment: e.target.value })} />
          <button className="btn-primary btn-lg w-full rounded-xl" onClick={sendFb}>Send feedback</button>
        </div>}
      </Sheet>
    </div>
  )
}
