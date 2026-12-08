import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg, fileUrl } from '../core/api'
import { useFetch, loadAppSettings } from '../core/hooks'
import { useBrand, applyBrandColor } from '../core/brand'
import { SETTINGS_SECTIONS, APP } from '../app/product'
import { FormFields } from '../ui/CrudPage'
import { PageHeader, Tabs, Loading, Icon, Field } from '../ui'

const SWATCHES = ['#B5452A', '#1F5F5B', '#1E3A5F', '#6B2D5C', '#7A5C1E', '#2F4F2F', '#8C1C13', '#3A3A3A', '#0F766E', '#4338CA']

function Branding({ values, set }) {
  const { reloadBrand } = useBrand()
  const [busy, setBusy] = useState(false)
  const upload = async e => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const r = await api.post('/settings/logo', fd)
      set({ ...values, logo: r.data.data.path }); reloadBrand(); toast.success('Logo updated')
    } catch (er) { toast.error(errMsg(er)) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <div className="w-20 h-20 rounded-xl border border-ink-200 bg-ink-50 flex items-center justify-center overflow-hidden">
          {values.logo ? <img src={fileUrl(values.logo)} className="w-full h-full object-contain" alt="logo" /> : <Icon name="image" size={24} className="text-ink-400" />}
        </div>
        <div>
          <p className="text-sm font-bold text-ink-900">Logo</p>
          <p className="text-xs text-ink-500 mb-2">Shown on the sidebar, login screen and printed bills. Square PNG works best.</p>
          <div className="flex gap-2">
            <label className="btn-secondary btn-sm cursor-pointer"><Icon name="upload" size={14} />{busy ? 'Uploading…' : 'Upload logo'}<input type="file" accept="image/*" className="hidden" onChange={upload} /></label>
            {values.logo && <button className="btn-ghost btn-sm text-red-600" onClick={() => set({ ...values, logo: '' })}>Remove</button>}
          </div>
        </div>
      </div>
      <Field label="Brand colour" hint="Buttons, highlights and charts use this colour across the app.">
        <div className="flex flex-wrap items-center gap-2">
          {SWATCHES.map(c => (
            <button key={c} type="button" onClick={() => { set({ ...values, brand_color: c }); applyBrandColor(c) }}
              className={`w-8 h-8 rounded-lg ring-offset-2 ${values.brand_color?.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-ink-900' : ''}`} style={{ background: c }} />
          ))}
          <input type="color" className="w-10 h-8 rounded-lg border border-ink-200 cursor-pointer" value={values.brand_color || APP.defaultColor} onChange={e => { set({ ...values, brand_color: e.target.value }); applyBrandColor(e.target.value) }} />
          <span className="text-xs font-mono text-ink-500">{values.brand_color}</span>
        </div>
      </Field>
      <FormFields values={values} onChange={set} fields={[
        { name: 'business_name', label: 'Business name', required: true },
        { name: 'business_tagline', label: 'Tagline', placeholder: 'Shown on the login screen' },
        { name: 'phone', label: 'Phone' },
        { name: 'email', label: 'Email' },
        { name: 'gstin', label: 'GSTIN' },
        { name: 'website', label: 'Website' },
        { name: 'address', label: 'Address', type: 'textarea', rows: 2 },
        { name: 'currency_symbol', label: 'Currency symbol', placeholder: '₹' },
        { name: 'footer_note', label: 'Footer note on bills / invoices', placeholder: 'Thank you! Visit again.' },
        { name: 'demo_mode', label: 'Show demo login buttons on the sign-in page', hint: 'Turn this OFF before going live — it displays the sample usernames and passwords.', type: 'toggle', span: 2 },
      ]} />
    </div>
  )
}

export default function Settings() {
  const { data, loading } = useFetch('/settings')
  const { reloadBrand } = useBrand()
  const [values, setValues] = useState({})
  const [tab, setTab] = useState('business')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (data) setValues(data) }, [data])

  const save = async () => {
    setBusy(true)
    try {
      const r = await api.put('/settings', values)
      setValues(r.data.data); toast.success('Settings saved'); reloadBrand(); loadAppSettings(true)
    } catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }

  const sections = [{ key: 'business', label: 'Business & branding', icon: 'building' }, ...SETTINGS_SECTIONS]
  const current = sections.find(s => s.key === tab)

  return (
    <div className="max-w-4xl">
      <PageHeader title="Settings" subtitle="Business details, branding, taxes and preferences" actions={<button className="btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />{busy ? 'Saving…' : 'Save changes'}</button>} />
      <Tabs tabs={sections} value={tab} onChange={setTab} className="mb-5" />
      {loading && !data ? <Loading /> : (
        <div className="card-pad">
          {current.description && <p className="text-sm text-ink-500 mb-5">{current.description}</p>}
          {tab === 'business' ? <Branding values={values} set={setValues} /> : current.render ? current.render(values, setValues) : <FormFields fields={current.fields} values={values} onChange={setValues} />}
        </div>
      )}
    </div>
  )
}
