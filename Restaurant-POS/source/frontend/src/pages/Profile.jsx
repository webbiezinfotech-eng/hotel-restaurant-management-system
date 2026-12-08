import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useAuth } from '../core/auth'
import { APP } from '../app/product'
import { PageHeader, Section, Avatar, Field, Badge } from '../ui'
import { dateTime } from '../core/format'

export default function Profile() {
  const { user, refresh } = useAuth()
  const [p, setP] = useState({ name: user?.name || '', phone: user?.phone || '', email: user?.email || '' })
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' })
  const [busy, setBusy] = useState(false)

  const saveProfile = async () => {
    setBusy(true)
    try { const r = await api.put('/auth/profile', p); toast.success(r.data.message); refresh() } catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }
  const savePw = async () => {
    if (pw.new_password !== pw.confirm) { toast.error('New passwords do not match'); return }
    setBusy(true)
    try { const r = await api.post('/auth/change-password', pw); toast.success(r.data.message); setPw({ current_password: '', new_password: '', confirm: '' }) } catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="My profile" subtitle="Your personal details and login password" />
      <div className="card-pad flex items-center gap-4 mb-5">
        <Avatar name={user?.name} size={56} />
        <div>
          <p className="text-lg font-bold text-ink-900">{user?.name}</p>
          <p className="text-sm text-ink-500">@{user?.username} · <Badge tone="brand">{APP.roleLabel(user?.role)}</Badge></p>
          <p className="text-xs text-ink-400 mt-1">Last login: {dateTime(user?.last_login_at)}</p>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <Section title="Personal details">
          <div className="p-5 space-y-4">
            <Field label="Full name"><input className="input" value={p.name} onChange={e => setP({ ...p, name: e.target.value })} /></Field>
            <Field label="Phone"><input className="input" value={p.phone} onChange={e => setP({ ...p, phone: e.target.value })} /></Field>
            <Field label="Email"><input className="input" value={p.email} onChange={e => setP({ ...p, email: e.target.value })} /></Field>
            <button className="btn-primary" disabled={busy} onClick={saveProfile}>Save details</button>
          </div>
        </Section>
        <Section title="Change password">
          <div className="p-5 space-y-4">
            <Field label="Current password"><input type="password" className="input" value={pw.current_password} onChange={e => setPw({ ...pw, current_password: e.target.value })} /></Field>
            <Field label="New password" hint="At least 6 characters"><input type="password" className="input" value={pw.new_password} onChange={e => setPw({ ...pw, new_password: e.target.value })} /></Field>
            <Field label="Confirm new password"><input type="password" className="input" value={pw.confirm} onChange={e => setPw({ ...pw, confirm: e.target.value })} /></Field>
            <button className="btn-dark" disabled={busy || !pw.current_password || !pw.new_password} onClick={savePw}>Update password</button>
          </div>
        </Section>
      </div>
    </div>
  )
}
