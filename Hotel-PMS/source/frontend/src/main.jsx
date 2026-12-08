import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import App from './App'
import { AuthProvider } from './core/auth'
import { BrandProvider } from './core/brand'
import { ConfirmHost } from './ui'
import './index.css'

class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  componentDidCatch(err, info) { console.error(err, info) }
  render() {
    if (!this.state.err) return this.props.children
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="card-pad max-w-md text-center">
          <p className="text-lg font-bold text-ink-900">Something went wrong on this screen</p>
          <p className="text-sm text-ink-500 mt-2">{String(this.state.err?.message || this.state.err)}</p>
          <button className="btn-primary mt-5" onClick={() => { this.setState({ err: null }); window.location.reload() }}>Reload</button>
        </div>
      </div>
    )
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <BrandProvider>
          <AuthProvider>
            <App />
            <ConfirmHost />
            <Toaster position="top-right" toastOptions={{ duration: 3200, style: { fontSize: 13, fontWeight: 600, borderRadius: 10, padding: '10px 14px' } }} />
          </AuthProvider>
        </BrandProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
)
