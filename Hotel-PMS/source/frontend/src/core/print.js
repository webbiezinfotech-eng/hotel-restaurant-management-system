/**
 * Print any HTML through a hidden iframe.
 *   paper: '80mm' | '58mm' | 'A4'
 * Thermal receipts use monospace-friendly compact CSS; A4 uses a clean invoice style.
 */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
export { esc }

const thermalCss = width => `
  @page { size: ${width} auto; margin: 0 }
  * { box-sizing: border-box }
  body { width: ${width}; margin: 0; padding: 3mm 3mm 6mm; font-family: 'Courier New', ui-monospace, monospace; font-size: ${width === '58mm' ? '10.5px' : '12px'}; color: #000; }
  .c { text-align: center } .r { text-align: right } .b { font-weight: 700 } .lg { font-size: 1.35em } .xl { font-size: 1.7em }
  .hr { border-top: 1px dashed #000; margin: 5px 0 }
  table { width: 100%; border-collapse: collapse } td, th { padding: 1.5px 0; vertical-align: top; font-size: inherit }
  th { text-align: left; border-bottom: 1px dashed #000 }
  .muted { opacity: .8 } .small { font-size: .88em }
  img.logo { max-width: 60%; max-height: 60px; display: block; margin: 0 auto 4px; filter: grayscale(1) }
`
const a4Css = `
  @page { size: A4; margin: 14mm }
  * { box-sizing: border-box }
  body { margin: 0; font-family: 'Manrope', system-ui, -apple-system, Segoe UI, sans-serif; font-size: 12.5px; color: #1d1d1f; }
  h1, h2, h3 { margin: 0 } .r { text-align: right } .c { text-align: center } .b { font-weight: 700 } .muted { color: #6b6b6b }
  table { width: 100%; border-collapse: collapse } th { text-align: left; font-size: 10.5px; text-transform: uppercase; letter-spacing: .05em; color: #6b6b6b; border-bottom: 1.5px solid #1d1d1f; padding: 7px 6px }
  td { padding: 7px 6px; border-bottom: 1px solid #e6e6e6 } .tot td { border: 0; padding: 4px 6px } .grand td { border-top: 1.5px solid #1d1d1f; font-size: 14px; font-weight: 800; padding-top: 8px }
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 14px; border-bottom: 2px solid #1d1d1f; margin-bottom: 18px }
  .box { border: 1px solid #e3e3e3; border-radius: 8px; padding: 10px 12px } .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px }
  .tag { display: inline-block; padding: 3px 8px; border-radius: 4px; background: #f1f1f1; font-size: 11px; font-weight: 700 }
  img.logo { max-height: 56px; max-width: 180px; margin-bottom: 6px }
`

export function printHtml(body, { paper = '80mm', title = 'Print' } = {}) {
  const css = paper === 'A4' ? a4Css : thermalCss(paper)
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${body}</body></html>`
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(iframe)
  const doc = iframe.contentWindow.document
  doc.open(); doc.write(html); doc.close()
  const go = () => {
    try { iframe.contentWindow.focus(); iframe.contentWindow.print() } finally {
      setTimeout(() => iframe.remove(), 1500)
    }
  }
  const imgs = Array.from(doc.images)
  if (!imgs.length) setTimeout(go, 120)
  else {
    let left = imgs.length
    const done = () => { if (--left <= 0) setTimeout(go, 80) }
    imgs.forEach(i => (i.complete ? done() : (i.onload = i.onerror = done)))
    setTimeout(() => left > 0 && go(), 2500)
  }
}

/** Two-column receipt row: label …… value */
export const row = (l, r, cls = '') => `<tr class="${cls}"><td>${l}</td><td class="r">${r}</td></tr>`
