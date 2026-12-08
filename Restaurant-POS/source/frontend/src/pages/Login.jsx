import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../core/auth'
import { useBrand } from '../core/brand'
import { errMsg } from '../core/api'
import { APP, homeFor } from '../app/product'
import { Icon } from '../ui'

export default function Login() {
  const { login, user, ready } = useAuth()
  const brand = useBrand()
  const nav = useNavigate()
  const [f, setF] = useState({ username: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)

  if (ready && user) return <Navigate to={homeFor(user)} replace />

  const submit = async e => {
    e.preventDefault()
    if (!f.username || !f.password) { toast.error('Enter username and password'); return }
    setBusy(true)
    try {
      const u = await login(f.username.trim(), f.password)
      toast.success(`Welcome, ${u.name.split(' ')[0]}`)
      nav(homeFor(u), { replace: true })
    } catch (er) { toast.error(errMsg(er, 'Login failed')) } finally { setBusy(false) }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_1fr] bg-white">
      <div className="relative hidden lg:flex flex-col justify-between p-12 bg-ink-950 text-white overflow-hidden">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)', backgroundSize: '22px 22px' }} />
        <div className="absolute -bottom-40 -right-32 w-[520px] h-[520px] rounded-full bg-brand-600/25 blur-3xl" />
        <div className="relative flex items-center gap-3">
          {brand.logoUrl ? <img src={brand.logoUrl} alt="" className="w-11 h-11 rounded-xl object-cover bg-white" />
            : <div className="w-11 h-11 rounded-xl bg-brand-600 flex items-center justify-center font-display text-xl font-bold">{(brand.business_name || 'A')[0]}</div>}
          <div>
            <p className="font-bold text-lg leading-tight">{brand.business_name}</p>
            <p className="text-xs text-ink-400">{APP.productName}</p>
          </div>
        </div>
        <div className="relative max-w-md">
          <h1 className="font-display text-[44px] leading-[1.05] font-semibold tracking-tight">{APP.loginHeadline}</h1>
          <p className="mt-4 text-ink-300 leading-relaxed">{brand.business_tagline || APP.loginTagline}</p>
          <ul className="mt-8 space-y-3">
            {APP.loginPoints.map(p => (
              <li key={p} className="flex items-center gap-3 text-sm text-ink-200">
                <span className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center"><Icon name="check" size={13} /></span>{p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-ink-500">© {new Date().getFullYear()} {brand.business_name}</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-[380px]">
          <div className="lg:hidden flex items-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center font-display text-lg font-bold">{(brand.business_name || 'A')[0]}</div>
            <div><p className="font-bold">{brand.business_name}</p><p className="text-xs text-ink-500">{APP.productName}</p></div>
          </div>
          <h2 className="text-2xl font-extrabold text-ink-900 tracking-tight">Sign in</h2>
          <p className="text-sm text-ink-500 mt-1.5 mb-8">Use the username and password given by your administrator.</p>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label">Username</label>
              <input className="input h-11" autoFocus autoComplete="username" value={f.username} onChange={e => setF({ ...f, username: e.target.value })} placeholder="e.g. admin" />
            </div>
            <div>
              <label className="label">Password</label>
              <div className="relative">
                <input className="input h-11 pr-11" type={show ? 'text' : 'password'} autoComplete="current-password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} placeholder="••••••••" />
                <button type="button" onClick={() => setShow(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-ink-400 hover:text-ink-700"><Icon name={show ? 'lock' : 'eye'} size={16} /></button>
              </div>
            </div>
            <button className="btn-primary btn-lg w-full" disabled={busy}>{busy ? 'Signing in…' : <>Sign in <Icon name="arrowRight" size={16} /></>}</button>
          </form>

          {brand.demo_mode === '1' && (
            <div className="mt-8 rounded-xl border border-dashed border-ink-200 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-400 mb-2">Demo accounts</p>
              <div className="grid grid-cols-2 gap-1.5">
                {APP.demoLogins.map(d => (
                  <button key={d.u} type="button" onClick={() => setF({ username: d.u, password: d.p })}
                    className="text-left px-2.5 py-2 rounded-lg hover:bg-ink-50 border border-ink-100">
                    <p className="text-xs font-bold text-ink-800">{d.role}</p>
                    <p className="text-[11px] text-ink-500 font-mono">{d.u} / {d.p}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
