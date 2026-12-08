import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useDebounce } from '../core/hooks'
import { useAuth } from '../core/auth'
import { useBrand } from '../core/brand'
import { exportExcel, exportPdf } from '../core/exporter'
import ImageUpload from './ImageUpload'
import { DataTable, Modal, PageHeader, Pagination, SearchBox, Icon, Toggle, confirm, RowActions, DateRange, Dropdown } from './index'

/**
 * Renders form inputs from a field schema.
 *   fields: [{ name, label, type, options, required, span, placeholder, hint, min, step, folder }]
 */
export function FormFields({ fields, values, onChange, cols = 2 }) {
  const set = (k, v) => onChange({ ...values, [k]: v })
  return (
    <div className={`grid gap-4 ${cols === 2 ? 'sm:grid-cols-2' : cols === 3 ? 'sm:grid-cols-3' : ''}`}>
      {fields.filter(f => !f.hidden || !f.hidden(values)).map(f => {
        const v = values[f.name] ?? ''
        const span = f.span === 2 || f.type === 'textarea' || f.type === 'image' ? 'sm:col-span-2' : f.span === 3 ? 'sm:col-span-3' : ''
        if (f.type === 'toggle') {
          return <div key={f.name} className={`${span} pt-1`}><Toggle checked={!!+v} onChange={c => set(f.name, c ? 1 : 0)} label={f.label} hint={f.hint} /></div>
        }
        if (f.type === 'heading') return <div key={f.name} className={`sm:col-span-${cols} pt-2 text-[11px] font-bold uppercase tracking-wider text-ink-400`}>{f.label}</div>
        return (
          <div key={f.name} className={span}>
            <label className="label">{f.label}{f.required && <span className="text-red-500"> *</span>}</label>
            {f.type === 'select' ? (
              <select className="input" value={v ?? ''} onChange={e => set(f.name, e.target.value)}>
                {!f.noEmpty && <option value="">{f.placeholder || 'Select…'}</option>}
                {(f.options || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea className="input" rows={f.rows || 3} value={v} placeholder={f.placeholder} onChange={e => set(f.name, e.target.value)} />
            ) : f.type === 'image' ? (
              <ImageUpload value={v} folder={f.folder} onChange={p => set(f.name, p)} />
            ) : (
              <input className="input" type={f.type === 'money' ? 'number' : f.type || 'text'} step={f.step || (f.type === 'money' ? '0.01' : undefined)} min={f.min}
                value={v} placeholder={f.placeholder} onChange={e => set(f.name, e.target.value)} />
            )}
            {f.hint && <p className="hint">{f.hint}</p>}
          </div>
        )
      })}
    </div>
  )
}

export const defaultsFor = (fields, extra = {}) => {
  const o = {}
  fields.forEach(f => { if (f.name && f.type !== 'heading') o[f.name] = f.default ?? (f.type === 'toggle' ? 1 : '') })
  return { ...o, ...extra }
}

export default function CrudPage({
  title, subtitle, endpoint, columns, fields, singular = 'Record', perm, paginate = true,
  filters = [], dateRange = false, exportCols, extraActions, rowActions, headerExtra, transform,
  formSize = 'md', canCreate = true, canDelete = true, emptyText, summary, initialFilters = {}, onSaved, children,
}) {
  const { can } = useAuth()
  const brand = useBrand()
  const writable = !perm || can(perm)
  const [q, setQ] = useState('')
  const dq = useDebounce(q)
  const [page, setPage] = useState(1)
  const [flt, setFlt] = useState(initialFilters)
  const [range, setRange] = useState({ from: '', to: '' })
  const params = useMemo(() => ({ q: dq, page, per_page: 25, ...flt, ...(dateRange && range.from ? range : {}), ...(paginate ? {} : { all: 1 }) }), [dq, page, flt, range, dateRange, paginate])
  const { data, meta, loading, reload } = useFetch(endpoint, params)
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => { setPage(1) }, [dq, flt, range])

  const open = row => setForm(row ? { ...defaultsFor(fields), ...row } : defaultsFor(fields))

  const save = async () => {
    setSaving(true)
    try {
      const body = {}
      fields.forEach(f => { if (f.name && f.type !== 'heading') body[f.name] = form[f.name] })
      const payload = transform ? transform(body, form) : body
      const r = form.id ? await api.put(`${endpoint}/${form.id}`, payload) : await api.post(endpoint, payload)
      toast.success(r.data.message)
      setForm(null)
      reload()
      onSaved?.(r.data.data)
    } catch (e) { toast.error(errMsg(e)) } finally { setSaving(false) }
  }

  const remove = async row => {
    const ok = await confirm({ title: `Delete ${singular.toLowerCase()}?`, message: `"${row.name || row.title || row.code || '#' + row.id}" will be removed. This cannot be undone.`, danger: true, confirmText: 'Delete' })
    if (!ok) return
    try { const r = await api.delete(`${endpoint}/${row.id}`); toast.success(r.data.message); reload() } catch (e) { toast.error(errMsg(e)) }
  }

  const doExport = async kind => {
    const r = await api.get(endpoint, { params: { ...params, all: 1 } })
    const cols = exportCols || columns.filter(c => c.key && !c.noExport).map(c => ({ key: c.key, label: c.label, money: c.money }))
    const fn = kind === 'pdf' ? exportPdf : exportExcel
    fn({ title, columns: cols, rows: r.data.data, business: brand.business_name, filename: title.toLowerCase().replace(/\s+/g, '-') })
  }

  const cols = [...columns]
  if (writable && (rowActions || true)) {
    cols.push({
      key: '_a', label: '', align: 'right', className: 'w-12', render: r => (
        <RowActions items={[
          { label: 'Edit', icon: 'edit', onClick: () => open(r) },
          ...(rowActions ? rowActions(r, reload) : []),
          canDelete && { divider: true },
          canDelete && { label: 'Delete', icon: 'trash', danger: true, onClick: () => remove(r) },
        ].filter(Boolean)} />
      ),
    })
  }

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} actions={<>
        {extraActions}
        <Dropdown trigger={<button className="btn-secondary"><Icon name="download" size={16} />Export</button>} items={[
          { label: 'Excel (.xlsx)', icon: 'download', onClick: () => doExport('xlsx') },
          { label: 'PDF', icon: 'printer', onClick: () => doExport('pdf') },
        ]} />
        {writable && canCreate && <button className="btn-primary" onClick={() => open(null)}><Icon name="plus" size={16} />Add {singular}</button>}
      </>} />
      {headerExtra}
      <div className="card">
        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-ink-100">
          <SearchBox value={q} onChange={setQ} className="w-full sm:w-64" />
          {filters.map(f => (
            <select key={f.name} className="input w-auto min-w-[140px]" value={flt[f.name] || ''} onChange={e => setFlt(p => ({ ...p, [f.name]: e.target.value }))}>
              <option value="">{f.label}: All</option>
              {f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ))}
          {dateRange && <DateRange from={range.from} to={range.to} onChange={setRange} compact />}
          {dateRange && range.from && <button className="btn-ghost btn-sm" onClick={() => setRange({ from: '', to: '' })}>Clear dates</button>}
          {summary && meta?.summary && <div className="ml-auto text-sm text-ink-600">{summary(meta.summary)}</div>}
        </div>
        {children}
        <DataTable columns={cols} rows={data || []} loading={loading} empty={emptyText} />
        {paginate && <Pagination meta={meta} onPage={setPage} />}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? `Edit ${singular.toLowerCase()}` : `New ${singular.toLowerCase()}`} size={formSize}
        footer={<><button className="btn-secondary" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</button></>}>
        {form && <FormFields fields={fields} values={form} onChange={setForm} />}
      </Modal>
    </div>
  )
}
