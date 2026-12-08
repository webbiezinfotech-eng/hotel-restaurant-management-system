import { FormFields } from '../ui/CrudPage'
import { Icon } from '../ui'

/** Editor for room GST slabs (stored as JSON in settings.room_gst_slabs). */
export default function GstSlabs({ values, onChange }) {
  let slabs = []
  try { slabs = JSON.parse(values.room_gst_slabs || '[]') } catch { slabs = [] }
  if (!slabs.length) slabs = [{ upto: 7500, rate: 5 }, { upto: null, rate: 18 }]
  const save = s => onChange({ ...values, room_gst_slabs: JSON.stringify(s) })
  const set = (i, k, v) => save(slabs.map((x, j) => (j === i ? { ...x, [k]: v === '' ? null : +v } : x)))
  return (
    <div className="space-y-6">
      <FormFields values={values} onChange={onChange} fields={[
        { name: 'gst_enabled', label: 'Charge GST', type: 'select', noEmpty: true, options: [{ value: '1', label: 'Yes' }, { value: '0', label: 'No (not registered)' }] },
        { name: 'service_gst_default', label: 'Default GST on services / food (%)', type: 'number' },
        { name: 'sac_code', label: 'SAC code for accommodation', placeholder: '996311' },
        { name: 'round_off', label: 'Round off invoice total', type: 'select', noEmpty: true, options: [{ value: '1', label: 'Yes' }, { value: '0', label: 'No' }] },
      ]} />
      <div>
        <p className="label">Room GST slabs (by tariff per night, after discount)</p>
        <div className="rounded-xl border border-ink-200 divide-y divide-ink-100">
          {slabs.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <span className="text-ink-500 w-28">{i === 0 ? 'Tariff up to' : s.upto === null ? 'Above that' : 'Next, up to'}</span>
              {s.upto !== null || i < slabs.length - 1 ? <input type="number" className="input input-sm w-32" value={s.upto ?? ''} placeholder="No limit" onChange={e => set(i, 'upto', e.target.value)} /> : <span className="w-32 text-ink-400">no limit</span>}
              <span className="text-ink-500">GST</span>
              <input type="number" className="input input-sm w-20" value={s.rate} onChange={e => set(i, 'rate', e.target.value)} /><span>%</span>
              {slabs.length > 1 && <button className="ml-auto text-ink-400 hover:text-red-600" onClick={() => save(slabs.filter((_, j) => j !== i))}><Icon name="x" size={15} /></button>}
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-2">
          <button className="btn-secondary btn-xs" onClick={() => save([...slabs.slice(0, -1), { upto: 0, rate: 0 }, slabs[slabs.length - 1]])}><Icon name="plus" size={12} />Add slab</button>
          <button className="btn-ghost btn-xs" onClick={() => save([{ upto: 7500, rate: 5 }, { upto: null, rate: 18 }])}>Reset to defaults (≤ ₹7,500: 5% · above: 18%)</button>
        </div>
        <p className="hint mt-2">Keep the last slab with no limit. Slabs are checked top to bottom.</p>
      </div>
    </div>
  )
}
