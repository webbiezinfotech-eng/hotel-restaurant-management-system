import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { uploadImage, fileUrl, errMsg } from '../core/api'
import Icon from './Icon'

export default function ImageUpload({ value, onChange, folder = 'misc', className = '', label = 'Upload image' }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const pick = async e => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 4 * 1024 * 1024) { toast.error('Image must be under 4 MB'); return }
    setBusy(true)
    try { onChange(await uploadImage(f, folder)) } catch (er) { toast.error(errMsg(er)) } finally { setBusy(false) }
  }
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="w-16 h-16 rounded-lg bg-ink-100 border border-ink-200 overflow-hidden flex items-center justify-center text-ink-400 shrink-0">
        {value ? <img src={fileUrl(value)} alt="" className="w-full h-full object-cover" /> : <Icon name="image" size={22} />}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex gap-2">
          <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => ref.current?.click()}>
            <Icon name="upload" size={14} />{busy ? 'Uploading…' : value ? 'Change' : label}
          </button>
          {value && <button type="button" className="btn-ghost btn-sm text-red-600" onClick={() => onChange('')}>Remove</button>}
        </div>
        <span className="text-[11px] text-ink-400">JPG, PNG or WEBP · max 4 MB</span>
      </div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={pick} />
    </div>
  )
}
