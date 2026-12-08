import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './core/auth'
import AppLayout from './layout/AppLayout'
import Login from './pages/Login'
import { Loading, EmptyState } from './ui'
import { ROUTES, PUBLIC_ROUTES, homeFor } from './app/product'
import Profile from './pages/Profile'

function Guard({ perm, children }) {
  const { user, ready, can } = useAuth()
  if (!ready) return <Loading label="Starting…" className="h-screen" />
  if (!user) return <Navigate to="/login" replace />
  if (perm && !can(perm)) {
    return <div className="card mt-10 max-w-lg mx-auto"><EmptyState icon="lock" title="No access" message="Your login does not have permission for this section. Ask the administrator to enable it from Staff → Permissions." /></div>
  }
  return children
}

function Home() {
  const { user } = useAuth()
  return <Navigate to={homeFor(user)} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {PUBLIC_ROUTES.map(r => <Route key={r.path} path={r.path} element={r.element} />)}
      <Route path="/" element={<Guard><AppLayout /></Guard>}>
        <Route index element={<Home />} />
        <Route path="profile" element={<Profile />} />
        {ROUTES.map(r => <Route key={r.path} path={r.path} element={<Guard perm={r.perm}>{r.element}</Guard>} />)}
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  )
}
