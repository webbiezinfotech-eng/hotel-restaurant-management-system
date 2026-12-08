import { useState } from 'react'
import toast from 'react-hot-toast'
import api, { errMsg } from '../core/api'
import { useFetch, useAppSettings } from '../core/hooks'
import { useAuth } from '../core/auth'
import { useBrand } from '../core/brand'
import { qrSvg } from '../core/qr'
import { printHtml, esc } from '../core/print'
import { PageHeader, Icon, Badge, Loading, InfoBanner, confirm } from '../ui'

export default function QrMenuAdmin() {
  const { data: tables, loading, reload } = useFetch('/tables', { all: 1 })
  const s = useAppSettings()
  const brand = useBrand()
  const { can } = useAuth()
  const [area, setArea] = useState('all')
  const base = (s.public_url || window.location.origin).replace(/\/+$/, '')
  const link = t => `${base}/m/${t.qr_token}`
  const list = (tables || []).filter(t => area === 'all' || t.area === area)
  const areas = [...new Set((tables || []).map(t => t.area))]

  const card = t => `
    <div style="border:1.5px solid #222;border-radius:14px;padding:18px;text-align:center;break-inside:avoid;margin-bottom:14px">
      <div style="font-weight:800;font-size:15px">${esc(brand.business_name || '')}</div>
      <div style="font-size:11px;color:#666;margin-bottom:8px">Scan to see the menu & order</div>
      ${qrSvg(link(t), { px: 190 })}
      <div style="font-size:26px;font-weight:800;margin-top:6px">Table ${esc(t.name)}</div>
      <div style="font-size:10px;color:#888">${esc(t.area)}</div>
    </div>`
  const printAll = () => printHtml(`<div style="columns:3;column-gap:14px">${list.map(card).join('')}</div>`, { paper: 'A4', title: 'Table QR codes' })
  const regen = async t => {
    if (!(await confirm({ title: `New QR for table ${t.name}?`, message: 'The old printed QR code for this table will stop working.', confirmText: 'Generate new' }))) return
    try { const r = await api.post(`/tables/${t.id}/regenerate-qr`); toast.success(r.data.message); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  const download = t => {
    const blob = new Blob([qrSvg(link(t), { px: 600 })], { type: 'image/svg+xml' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `table-${t.name}-qr.svg`; a.click()
  }

  return (
    <div>
      <PageHeader title="QR menu & table ordering" subtitle="Each table has its own QR code. Guests scan it to see the live menu and order — prices and availability are always current."
        actions={<><a className="btn-secondary" href={tables?.[0] ? link(tables[0]) : '#'} target="_blank" rel="noreferrer"><Icon name="eye" size={16} />Preview as guest</a><button className="btn-primary" onClick={printAll}><Icon name="printer" size={16} />Print QR cards</button></>} />
      <div className="grid md:grid-cols-3 gap-3 mb-5">
        <div className="card-pad"><p className="text-xs text-ink-500">QR ordering</p><p className="font-bold mt-1">{s.qr_ordering_enabled === '0' ? 'Menu only — ordering off' : 'Menu + ordering on'}</p></div>
        <div className="card-pad"><p className="text-xs text-ink-500">New QR orders</p><p className="font-bold mt-1">{s.qr_require_approval === '0' ? 'Go straight to kitchen' : 'Need staff approval first'}</p></div>
        <div className="card-pad"><p className="text-xs text-ink-500">QR links point to</p><p className="font-bold mt-1 truncate font-mono text-sm">{base}</p></div>
      </div>
      {!s.public_url && <div className="mb-5"><InfoBanner tone="blue" action={can('settings') && <a href="/settings" className="btn-secondary btn-sm">Settings</a>}>QR codes use the address you are on right now. Set your public website address in Settings → QR ordering before printing.</InfoBanner></div>}
      <div className="flex flex-wrap gap-1.5 mb-4">
        <button className={`chip ${area === 'all' ? 'chip-active' : ''}`} onClick={() => setArea('all')}>All</button>
        {areas.map(a => <button key={a} className={`chip ${area === a ? 'chip-active' : ''}`} onClick={() => setArea(a)}>{a}</button>)}
      </div>
      {loading ? <Loading /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {list.map(t => (
            <div key={t.id} className="card p-4 text-center">
              <div className="mx-auto w-[150px]" dangerouslySetInnerHTML={{ __html: qrSvg(link(t), { px: 150 }) }} />
              <p className="text-lg font-extrabold mt-2">Table {t.name}</p>
              <Badge>{t.area}</Badge>
              <div className="flex justify-center gap-1 mt-3">
                <a className="btn-ghost btn-xs" href={link(t)} target="_blank" rel="noreferrer" title="Open"><Icon name="eye" size={14} /></a>
                <button className="btn-ghost btn-xs" title="Copy link" onClick={() => { navigator.clipboard?.writeText(link(t)); toast.success('Link copied') }}><Icon name="copy" size={14} /></button>
                <button className="btn-ghost btn-xs" title="Download SVG" onClick={() => download(t)}><Icon name="download" size={14} /></button>
                <button className="btn-ghost btn-xs" title="Print" onClick={() => printHtml(card(t), { paper: 'A4', title: `Table ${t.name}` })}><Icon name="printer" size={14} /></button>
                {can('settings') && <button className="btn-ghost btn-xs" title="New QR code" onClick={() => regen(t)}><Icon name="refresh" size={14} /></button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
