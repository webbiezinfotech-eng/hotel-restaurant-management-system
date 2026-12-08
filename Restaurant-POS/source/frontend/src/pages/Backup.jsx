import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch } from '../core/hooks'
import { useAuth } from '../core/auth'
import { num, titleCase } from '../core/format'
import { PageHeader, Section, Icon, confirm, InfoBanner, Loading } from '../ui'

export default function Backup() {
  const { data, loading, reload } = useFetch('/backup/stats')
  const { logout } = useAuth()
  const [busy, setBusy] = useState(false)

  const download = async () => {
    setBusy(true)
    try {
      const r = await api.get('/backup/export', { responseType: 'blob', timeout: 120000 })
      const url = URL.createObjectURL(r.data)
      const a = document.createElement('a')
      a.href = url
      a.download = (r.headers['content-disposition'] || '').match(/filename="(.+)"/)?.[1] || 'backup.json'
      a.click(); URL.revokeObjectURL(url)
      toast.success('Backup downloaded')
    } catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }

  const restore = async e => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    const ok = await confirm({ title: 'Restore this backup?', message: 'ALL current data will be replaced by the data in the backup file. This cannot be undone. Download a fresh backup first if unsure.', danger: true, confirmText: 'Yes, restore' })
    if (!ok) return
    setBusy(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const r = await api.post('/backup/import', fd, { timeout: 300000 })
      toast.success(r.data.message); await logout(); window.location.href = '/login'
    } catch (er) { toast.error(errMsg(er)) } finally { setBusy(false); reload() }
  }

  const total = (data || []).reduce((a, t) => a + t.rows, 0)
  return (
    <div className="max-w-4xl">
      <PageHeader title="Backup & restore" subtitle="Download a complete copy of your data, or restore from an earlier backup" />
      <div className="grid sm:grid-cols-2 gap-5 mb-5">
        <div className="card-pad">
          <Icon name="download" size={22} className="text-brand-600" />
          <p className="font-bold text-ink-900 mt-3">Download backup</p>
          <p className="text-sm text-ink-500 mt-1 mb-4">A single compressed file (.json.gz) with every table ({num(total)} records). Keep it somewhere safe — e.g. Google Drive.</p>
          <button className="btn-primary" disabled={busy} onClick={download}>{busy ? 'Working…' : 'Download now'}</button>
        </div>
        <div className="card-pad">
          <Icon name="upload" size={22} className="text-ink-700" />
          <p className="font-bold text-ink-900 mt-3">Restore from file</p>
          <p className="text-sm text-ink-500 mt-1 mb-4">Replaces all current data with the backup. You'll be signed out afterwards.</p>
          <label className={`btn-danger-soft cursor-pointer ${busy ? 'opacity-50 pointer-events-none' : ''}`}>Choose backup file<input type="file" accept=".gz,.json,application/gzip,application/json" className="hidden" onChange={restore} /></label>
        </div>
      </div>
      <div className="mb-5"><InfoBanner tone="blue">Tip: take a backup at the end of every week. Your hosting provider's database backup (phpMyAdmin → Export) is a good second copy.</InfoBanner></div>
      <Section title="What's in your database">
        {loading ? <Loading /> : (
          <div className="grid sm:grid-cols-3 gap-px bg-ink-100">
            {data?.map(t => (
              <div key={t.table} className="bg-white px-4 py-3 flex justify-between text-sm"><span className="text-ink-600">{titleCase(t.table)}</span><b className="tabular-nums">{num(t.rows)}</b></div>
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}
