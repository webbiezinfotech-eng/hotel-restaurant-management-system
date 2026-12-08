import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg, fileUrl } from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { useBrand } from '../core/brand'
import { money, qty as fq } from '../core/format'
import { exportExcel } from '../core/exporter'
import { PageHeader, Modal, Icon, VegMark, Badge, SearchBox, Toggle, Field, Tabs, Loading, EmptyState, Segmented, confirm, RowActions } from '../ui'
import ImageUpload from '../ui/ImageUpload'

const blank = { name: '', category_id: '', short_code: '', description: '', price: '', cost_price: '', food_type: 'veg', image: '', is_available: 1, is_featured: 0, spice_level: 0, prep_minutes: 15, sort_order: 0, variants: [], addons: [], recipe: [] }

function ItemForm({ open, initial, cats, onClose, onSaved }) {
  const { data: ings } = useFetch(open ? '/ingredients' : null, { all: 1 })
  const [f, setF] = useState(blank)
  const [tab, setTab] = useState('basic')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setTab('basic')
    if (initial?.id) {
      api.get(`/menu-items/${initial.id}`).then(r => {
        const d = r.data.data
        setF({ ...blank, ...d, recipe: d.recipe.map(x => ({ ingredient_id: String(x.ingredient_id), qty: x.qty })) })
      })
    } else setF({ ...blank, category_id: cats?.[0]?.id ? String(cats[0].id) : '' })
  }, [open, initial, cats])

  const s = (k, v) => setF(p => ({ ...p, [k]: v }))
  const list = (k, i, patch) => setF(p => ({ ...p, [k]: p[k].map((x, j) => (j === i ? { ...x, ...patch } : x)) }))
  const add = (k, row) => setF(p => ({ ...p, [k]: [...p[k], row] }))
  const del = (k, i) => setF(p => ({ ...p, [k]: p[k].filter((_, j) => j !== i) }))
  const foodCost = f.recipe.reduce((a, r) => { const g = ings?.find(x => String(x.id) === String(r.ingredient_id)); return a + (g ? +g.cost_per_unit * (+r.qty || 0) : 0) }, 0)

  const save = async () => {
    setBusy(true)
    try {
      const body = { ...f, recipe: f.recipe.filter(r => r.ingredient_id && +r.qty > 0), variants: f.variants.filter(v => v.name), addons: f.addons.filter(a => a.name) }
      const r = f.id ? await api.put(`/menu-items/${f.id}`, body) : await api.post('/menu-items', body)
      toast.success(f.id ? 'Item updated' : 'Item added'); onSaved(); onClose()
    } catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg" title={f.id ? `Edit · ${f.name}` : 'Add menu item'}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save item'}</button></>}>
      <Tabs value={tab} onChange={setTab} className="-mt-2 mb-4" tabs={[{ key: 'basic', label: 'Details' }, { key: 'options', label: `Variants & add-ons (${f.variants.length + f.addons.length})` }, { key: 'recipe', label: `Recipe (${f.recipe.length})` }]} />
      {tab === 'basic' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Dish name" required className="sm:col-span-2"><input className="input" value={f.name} onChange={e => s('name', e.target.value)} /></Field>
          <Field label="Category" required><select className="input" value={f.category_id} onChange={e => s('category_id', e.target.value)}>{cats?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Food type"><Segmented value={f.food_type} onChange={v => s('food_type', v)} options={[{ value: 'veg', label: 'Veg' }, { value: 'nonveg', label: 'Non-veg' }, { value: 'egg', label: 'Egg' }]} /></Field>
          <Field label="Price (₹)" required hint={f.variants.length ? 'Variants have their own prices' : ''}><input type="number" className="input" value={f.price} onChange={e => s('price', e.target.value)} /></Field>
          <Field label="Short code" hint="Type it in POS search for quick add"><input className="input" value={f.short_code || ''} onChange={e => s('short_code', e.target.value)} /></Field>
          <Field label="Description" className="sm:col-span-2"><textarea className="input" rows={2} value={f.description || ''} onChange={e => s('description', e.target.value)} placeholder="Shown on the QR menu" /></Field>
          <Field label="Photo" className="sm:col-span-2"><ImageUpload value={f.image} folder="menu" onChange={p => s('image', p)} /></Field>
          <Field label="Prep time (minutes)"><input type="number" className="input" value={f.prep_minutes} onChange={e => s('prep_minutes', e.target.value)} /></Field>
          <Field label="Spice level"><select className="input" value={f.spice_level} onChange={e => s('spice_level', e.target.value)}>{['Not spicy', 'Mild', 'Medium', 'Hot'].map((l, i) => <option key={i} value={i}>{l}</option>)}</select></Field>
          <Field label="Display order"><input type="number" className="input" value={f.sort_order} onChange={e => s('sort_order', e.target.value)} /></Field>
          <div className="space-y-3 pt-6">
            <Toggle checked={!!+f.is_available} onChange={v => s('is_available', v ? 1 : 0)} label="Available (in stock)" />
            <Toggle checked={!!+f.is_featured} onChange={v => s('is_featured', v ? 1 : 0)} label="Chef's special / featured" />
          </div>
        </div>
      )}
      {tab === 'options' && (
        <div className="space-y-6">
          <div>
            <div className="flex items-center justify-between mb-2"><div><p className="text-sm font-bold">Variants / sizes</p><p className="text-xs text-ink-500">e.g. Half / Full, Regular / Large. Guest must choose one.</p></div>
              <button className="btn-secondary btn-sm" onClick={() => add('variants', { name: '', price: '', recipe_factor: 1 })}><Icon name="plus" size={14} />Add</button></div>
            {f.variants.map((v, i) => (
              <div key={i} className="grid grid-cols-[1fr_120px_120px_36px] gap-2 mb-2">
                <input className="input" placeholder="Name (Half)" value={v.name} onChange={e => list('variants', i, { name: e.target.value })} />
                <input type="number" className="input" placeholder="Price" value={v.price} onChange={e => list('variants', i, { price: e.target.value })} />
                <input type="number" step="0.1" className="input" title="Recipe quantity factor (Half = 0.5)" placeholder="Recipe ×" value={v.recipe_factor} onChange={e => list('variants', i, { recipe_factor: e.target.value })} />
                <button className="btn-ghost btn-icon text-red-600" onClick={() => del('variants', i)}><Icon name="trash" size={15} /></button>
              </div>
            ))}
            {!f.variants.length && <p className="text-xs text-ink-400">No variants — single price.</p>}
          </div>
          <div>
            <div className="flex items-center justify-between mb-2"><div><p className="text-sm font-bold">Add-ons</p><p className="text-xs text-ink-500">Optional extras like extra cheese, raita.</p></div>
              <button className="btn-secondary btn-sm" onClick={() => add('addons', { name: '', price: '' })}><Icon name="plus" size={14} />Add</button></div>
            {f.addons.map((a, i) => (
              <div key={i} className="grid grid-cols-[1fr_120px_36px] gap-2 mb-2">
                <input className="input" placeholder="Name" value={a.name} onChange={e => list('addons', i, { name: e.target.value })} />
                <input type="number" className="input" placeholder="Price" value={a.price} onChange={e => list('addons', i, { price: e.target.value })} />
                <button className="btn-ghost btn-icon text-red-600" onClick={() => del('addons', i)}><Icon name="trash" size={15} /></button>
              </div>
            ))}
          </div>
        </div>
      )}
      {tab === 'recipe' && (
        <div>
          <p className="text-xs text-ink-500 mb-3">Ingredients used for ONE full portion. Stock is reduced automatically when the dish is billed.</p>
          {f.recipe.map((r, i) => {
            const g = ings?.find(x => String(x.id) === String(r.ingredient_id))
            return (
              <div key={i} className="grid grid-cols-[1fr_120px_70px_36px] gap-2 mb-2 items-center">
                <select className="input" value={r.ingredient_id} onChange={e => list('recipe', i, { ingredient_id: e.target.value })}>
                  <option value="">Choose ingredient…</option>{ings?.map(x => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}
                </select>
                <input type="number" step="0.001" className="input" placeholder="Qty" value={r.qty} onChange={e => list('recipe', i, { qty: e.target.value })} />
                <span className="text-xs text-ink-500">{g?.unit}</span>
                <button className="btn-ghost btn-icon text-red-600" onClick={() => del('recipe', i)}><Icon name="trash" size={15} /></button>
              </div>
            )
          })}
          <button className="btn-secondary btn-sm" onClick={() => add('recipe', { ingredient_id: '', qty: '' })}><Icon name="plus" size={14} />Add ingredient</button>
          {f.recipe.length > 0 && <div className="mt-4 rounded-lg bg-ink-50 px-3 py-2.5 text-sm flex justify-between"><span className="text-ink-600">Estimated food cost per portion</span><b>{money(foodCost)} {+f.price > 0 && <span className="text-xs text-ink-500 font-semibold">({Math.round((foodCost / +f.price) * 100)}% of price)</span>}</b></div>}
        </div>
      )}
    </Modal>
  )
}

export default function MenuItems() {
  const brand = useBrand()
  const { data: cats } = useFetch('/menu-categories')
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [cat, setCat] = useState('')
  const [type, setType] = useState('')
  const [avail, setAvail] = useState('')
  const [view, setView] = useState('grid')
  const { data, loading, reload } = useFetch('/menu-items', { q: dq, category_id: cat, food_type: type, available: avail })
  const [edit, setEdit] = useState(null)
  const grouped = useMemo(() => (data || []).reduce((a, i) => { (a[i.category_name] = a[i.category_name] || []).push(i); return a }, {}), [data])

  const toggle = async it => { try { const r = await api.post(`/menu-items/${it.id}/toggle`); toast.success(r.data.message); reload() } catch (e) { toast.error(errMsg(e)) } }
  const remove = async it => {
    if (!(await confirm({ title: `Remove ${it.name}?`, message: 'It disappears from POS and QR menu. Past bills are unaffected.', danger: true, confirmText: 'Remove' }))) return
    try { await api.delete(`/menu-items/${it.id}`); toast.success('Removed'); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const price = i => (i.variants.length ? `${money(Math.min(...i.variants.map(v => +v.price))).replace('.00', '')}+` : money(i.price).replace('.00', ''))

  return (
    <div>
      <PageHeader title="Menu items" subtitle={`${data?.length || 0} dishes · changes reflect instantly on POS and the QR menu`}
        actions={<>
          <button className="btn-secondary" onClick={() => exportExcel({ title: 'Menu', business: brand.business_name, rows: data || [], columns: [{ key: 'name', label: 'Item' }, { key: 'category_name', label: 'Category' }, { key: 'food_type', label: 'Type' }, { key: 'price', label: 'Price', money: true }, { value: r => r.variants.map(v => `${v.name}: ${v.price}`).join(', '), label: 'Variants' }, { value: r => (+r.is_available ? 'Yes' : 'No'), label: 'Available' }] })}><Icon name="download" size={16} />Excel</button>
          <button className="btn-primary" onClick={() => setEdit({})}><Icon name="plus" size={16} />Add item</button>
        </>} />
      <div className="card mb-4">
        <div className="flex flex-wrap items-center gap-2 p-3">
          <SearchBox value={q} onChange={setQ} className="w-full sm:w-60" />
          <select className="input w-auto" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{cats?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select className="input w-auto" value={type} onChange={e => setType(e.target.value)}><option value="">Veg & non-veg</option><option value="veg">Veg</option><option value="nonveg">Non-veg</option><option value="egg">Egg</option></select>
          <select className="input w-auto" value={avail} onChange={e => setAvail(e.target.value)}><option value="">Any availability</option><option value="1">Available</option><option value="0">Out of stock</option></select>
          <div className="flex-1" />
          <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'grid', label: 'Cards' }, { value: 'list', label: 'List' }]} />
        </div>
      </div>
      {loading && !data ? <Loading /> : !data?.length ? <div className="card"><EmptyState icon="book" title="No dishes found" action={<button className="btn-primary" onClick={() => setEdit({})}>Add item</button>} /></div> : (
        Object.entries(grouped).map(([c, items]) => (
          <div key={c} className="mb-6">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-400 mb-2">{c} · {items.length}</p>
            {view === 'grid' ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {items.map(i => (
                  <div key={i.id} className={`card p-3.5 flex gap-3 ${!+i.is_available ? 'opacity-60' : ''}`}>
                    <div className="w-16 h-16 rounded-lg bg-ink-100 overflow-hidden shrink-0 flex items-center justify-center">{i.image ? <img src={fileUrl(i.image)} className="w-full h-full object-cover" alt="" /> : <Icon name="image" className="text-ink-300" />}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start gap-1.5"><VegMark type={i.food_type} /><p className="font-semibold text-sm text-ink-900 leading-tight truncate">{i.name}</p></div>
                      <p className="text-sm font-extrabold mt-1">{price(i)}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {i.variants.length > 0 && <Badge>{i.variants.length} sizes</Badge>}
                        {+i.recipe_count > 0 && <Badge tone="blue">Recipe</Badge>}
                        {!!+i.is_featured && <Badge tone="brand">Special</Badge>}
                      </div>
                    </div>
                    <div className="flex flex-col items-end justify-between">
                      <RowActions items={[{ label: 'Edit', icon: 'edit', onClick: () => setEdit(i) }, { label: 'Remove', icon: 'trash', danger: true, onClick: () => remove(i) }]} />
                      <Toggle checked={!!+i.is_available} onChange={() => toggle(i)} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="card divide-y divide-ink-100">
                {items.map(i => (
                  <div key={i.id} className={`flex items-center gap-3 px-4 py-2.5 ${!+i.is_available ? 'opacity-60' : ''}`}>
                    <VegMark type={i.food_type} />
                    <span className="flex-1 font-medium text-sm">{i.name} {i.short_code && <span className="text-xs text-ink-400 font-mono">#{i.short_code}</span>}</span>
                    <span className="text-xs text-ink-500 hidden sm:block">{i.variants.map(v => `${v.name} ${money(v.price).replace('.00', '')}`).join(' · ')}</span>
                    <b className="w-20 text-right text-sm">{price(i)}</b>
                    <Toggle checked={!!+i.is_available} onChange={() => toggle(i)} />
                    <RowActions items={[{ label: 'Edit', icon: 'edit', onClick: () => setEdit(i) }, { label: 'Remove', icon: 'trash', danger: true, onClick: () => remove(i) }]} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))
      )}
      <ItemForm open={!!edit} initial={edit} cats={cats} onClose={() => setEdit(null)} onSaved={reload} />
    </div>
  )
}
