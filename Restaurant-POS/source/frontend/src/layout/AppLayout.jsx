import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../core/auth'
import { useBrand } from '../core/brand'
import { NAV, APP } from '../app/product'
import TopbarExtra from '../app/TopbarExtra'
import { Avatar, Dropdown, Icon } from '../ui'
import api, { errMsg } from '../core/api'
import { titleCase } from '../core/format'

function ClockButton() {
  const [rec, setRec] = useState(undefined)
  const load = () => api.get('/attendance/me').then(r => setRec(r.data.data)).catch(() => setRec(null))
  useEffect(() => { load() }, [])
  if (rec === undefined) return null
  const clockedIn = rec?.check_in && !rec?.check_out
  if (rec?.check_out) return <span className="hidden md:inline-flex badge bg-ink-100 text-ink-500">Shift done</span>
  const act = async () => {
    try { const r = await api.post('/attendance/clock', { action: clockedIn ? 'out' : 'in' }); toast.success(r.data.message); load() } catch (e) { toast.error(errMsg(e)) }
  }
  return (
    <button onClick={act} className={`hidden md:inline-flex btn-sm btn ${clockedIn ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'btn-secondary'}`}>
      <span className={`w-2 h-2 rounded-full ${clockedIn ? 'bg-emerald-500' : 'bg-ink-300'}`} />{clockedIn ? 'Clock out' : 'Clock in'}
    </button>
  )
}

export default function AppLayout() {
  const { user, logout, can } = useAuth()
  const brand = useBrand()
  const nav = useNavigate()
  const loc = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => { setOpen(false) }, [loc.pathname])

  const items = useMemo(() => NAV.map(s => {
    if (s.items) {
      const kids = s.items.filter(i => can(i.perm))
      return kids.length ? { ...s, items: kids } : null
    }
    return can(s.perm) ? s : null
  }).filter(Boolean), [can])

  const signOut = async () => { await logout(); toast.success('Signed out'); nav('/login') }

  const sidebar = (
    <aside className="h-full w-[248px] bg-ink-950 text-white flex flex-col">
      <div className="h-16 px-4 flex items-center gap-3 border-b border-white/5 shrink-0">
        {brand.logoUrl
          ? <img src={brand.logoUrl} alt="" className="w-9 h-9 rounded-lg object-cover bg-white" />
          : <div className="w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center font-display font-bold text-lg">{(brand.business_name || 'A')[0]}</div>}
        <div className="min-w-0">
          <p className="font-bold text-[14px] leading-tight truncate">{brand.business_name}</p>
          <p className="text-[11px] text-ink-400 truncate">{APP.productName}</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5 scrollbar-none">
        {items.map((s, i) => s.items ? (
          <div key={i} className="pt-4">
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink-500">{s.group}</p>
            {s.items.map(it => (
              <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <Icon name={it.icon} size={17} />{it.label}
              </NavLink>
            ))}
          </div>
        ) : (
          <NavLink key={s.to} to={s.to} end={s.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <Icon name={s.icon} size={17} />{s.label}
          </NavLink>
        ))}
      </nav>
      <div className="p-3 border-t border-white/5">
        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg">
          <Avatar name={user?.name} size={30} />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold truncate">{user?.name}</p>
            <p className="text-[11px] text-ink-400 truncate">{APP.roleLabel(user?.role) || titleCase(user?.role)}</p>
          </div>
          <button title="Sign out" onClick={signOut} className="text-ink-400 hover:text-white p-1.5 rounded-md hover:bg-white/5"><Icon name="logout" size={16} /></button>
        </div>
      </div>
    </aside>
  )

  return (
    <div className="h-screen flex overflow-hidden">
      <div className="hidden lg:block shrink-0">{sidebar}</div>
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-ink-950/50" onClick={() => setOpen(false)} />
          <div className="relative animate-in">{sidebar}</div>
        </div>
      )}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print h-16 shrink-0 bg-white/80 backdrop-blur border-b border-ink-200/70 flex items-center gap-3 px-4 sm:px-6">
          <button className="lg:hidden btn-ghost btn-icon -ml-2" onClick={() => setOpen(true)}><Icon name="menu" /></button>
          <div className="hidden sm:block text-[13px] text-ink-500">
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
          <div className="flex-1" />
          <TopbarExtra />
          <ClockButton />
          <Dropdown trigger={
            <button className="flex items-center gap-2 h-9 pl-1 pr-2 rounded-full hover:bg-ink-100">
              <Avatar name={user?.name} size={28} /><span className="hidden sm:inline text-[13px] font-semibold text-ink-800">{user?.name?.split(' ')[0]}</span><Icon name="chevronDown" size={14} className="text-ink-400" />
            </button>
          } items={[
            { label: 'My profile & password', icon: 'user', onClick: () => nav('/profile') },
            can('settings') && { label: 'Settings', icon: 'settings', onClick: () => nav('/settings') },
            { divider: true },
            { label: 'Sign out', icon: 'logout', danger: true, onClick: signOut },
          ].filter(Boolean)} />
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[1480px] mx-auto px-4 sm:px-6 py-5 sm:py-6"><Outlet /></div>
        </main>
      </div>
    </div>
  )
}
