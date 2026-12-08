/**
 * Restaurant print templates — KOT and customer bill (thermal 58/80 mm or A4).
 */
import { printHtml, esc, row } from '../core/print'
import { money, dateTime, time, titleCase } from '../core/format'
import { qrSvg } from '../core/qr'
import { fileUrl } from '../core/api'

const TYPE = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' }

export function printKot(order, kot, settings = {}) {
  const items = (order.items || []).filter(i => (kot ? i.kot_id === kot.id : true) && i.status === 'active')
  const paper = settings.paper_size === '58mm' ? '58mm' : '80mm'
  const body = `
    <div class="c b lg">KITCHEN ORDER TICKET</div>
    <div class="c b xl">${order.table_name ? 'TABLE ' + esc(order.table_name) : esc(TYPE[order.order_type] || '').toUpperCase()}</div>
    <div class="hr"></div>
    <table>
      ${row('KOT #', `<b>${kot ? kot.kot_no : '—'}</b>`)}
      ${row('Order', esc(order.order_no))}
      ${row('Time', time(kot?.created_at || order.created_at))}
      ${order.waiter_name ? row('Waiter', esc(order.waiter_name)) : ''}
      ${order.guests > 1 ? row('Guests', order.guests) : ''}
    </table>
    <div class="hr"></div>
    <table><tr><th>Item</th><th class="r">Qty</th></tr>
      ${items.map(i => `<tr><td class="b">${esc(i.name)}${i.variant_name ? ` (${esc(i.variant_name)})` : ''}
        ${(i.addons || []).length ? `<div class="small">+ ${i.addons.map(a => esc(a.name)).join(', ')}</div>` : ''}
        ${i.note ? `<div class="small">» ${esc(i.note)}</div>` : ''}</td><td class="r b lg">${+i.qty}</td></tr>`).join('')}
    </table>
    ${kot?.note || order.note ? `<div class="hr"></div><div class="b">Note: ${esc(kot?.note || order.note)}</div>` : ''}
    <div class="hr"></div><div class="c small">${dateTime(new Date())}</div>`
  printHtml(body, { paper, title: `KOT ${kot?.kot_no || ''}` })
}

export function billHtml(bill, settings = {}, brand = {}) {
  const thermal = settings.paper_size !== 'A4'
  const logo = settings.print_logo !== '0' && brand.logo ? `<img class="logo" src="${fileUrl(brand.logo)}"/>` : ''
  const upi = settings.upi_id && +bill.due_amount > 0
    ? `<div class="c" style="margin-top:6px">${qrSvg(`upi://pay?pa=${settings.upi_id}&pn=${encodeURIComponent(brand.business_name || '')}&am=${(+bill.due_amount).toFixed(2)}&cu=INR&tn=${bill.bill_no}`, { px: 120 })}<div class="small">Scan to pay ${money(bill.due_amount)}</div></div>`
    : ''
  const lines = bill.items.map(i => `
      <tr><td>${esc(i.name)}${i.variant_name ? ` (${esc(i.variant_name)})` : ''}${(i.addons || []).length ? `<div class="small muted">+ ${i.addons.map(a => esc(a.name)).join(', ')}</div>` : ''}</td>
      <td class="r">${+i.qty}</td>${thermal ? '' : `<td class="r">${money(i.unit_price)}</td>`}<td class="r">${money(i.line_total)}</td></tr>`).join('')
  const totals = [
    ['Subtotal', money(bill.subtotal)],
    +bill.discount_amount ? [`Discount${bill.coupon_code ? ` (${esc(bill.coupon_code)})` : bill.discount_type === 'percent' ? ` (${+bill.discount_value}%)` : ''}`, '−' + money(bill.discount_amount)] : null,
    +bill.service_charge ? ['Service charge', money(bill.service_charge)] : null,
    +bill.packaging_charge ? ['Packaging', money(bill.packaging_charge)] : null,
    +bill.delivery_charge ? ['Delivery', money(bill.delivery_charge)] : null,
    +bill.tax_total ? [`CGST @ ${(+bill.tax_rate / 2).toFixed(1)}%`, money(bill.cgst)] : null,
    +bill.tax_total ? [`SGST @ ${(+bill.tax_rate / 2).toFixed(1)}%`, money(bill.sgst)] : null,
    +bill.round_off ? ['Round off', money(bill.round_off)] : null,
  ].filter(Boolean)
  const pays = (bill.payments || []).filter(p => p.kind === 'payment').map(p => row(titleCase(p.mode), money(p.amount))).join('')
  const refunds = (bill.payments || []).filter(p => p.kind === 'refund').map(p => row(`Refund (${titleCase(p.mode)})`, '−' + money(p.amount))).join('')
  const head = `
    ${logo}
    <div class="c b lg">${esc(brand.business_name || '')}</div>
    <div class="c small">${esc(brand.address || '')}</div>
    <div class="c small">${brand.phone ? 'Ph: ' + esc(brand.phone) : ''}${brand.gstin ? ' · GSTIN: ' + esc(brand.gstin) : ''}</div>
    ${settings.fssai_no ? `<div class="c small">FSSAI: ${esc(settings.fssai_no)}</div>` : ''}
    ${settings.bill_header_note ? `<div class="c small b">${esc(settings.bill_header_note)}</div>` : ''}`

  if (!thermal) {
    return `
    <div class="head"><div>${logo}<h2>${esc(brand.business_name || '')}</h2><div class="muted">${esc(brand.address || '')}</div><div class="muted">${esc(brand.phone || '')} ${brand.gstin ? '· GSTIN ' + esc(brand.gstin) : ''}</div></div>
    <div class="r"><h1 style="font-size:22px">TAX INVOICE</h1><div class="b" style="margin-top:6px">${esc(bill.bill_no)}</div><div class="muted">${dateTime(bill.created_at)}</div>${bill.status === 'cancelled' ? '<div class="tag" style="background:#fee2e2;color:#991b1b">CANCELLED</div>' : ''}</div></div>
    <div class="grid2"><div class="box"><div class="muted">Billed to</div><div class="b">${esc(bill.customer_name || bill.order_customer || 'Walk-in guest')}</div><div>${esc(bill.customer_phone || '')}</div>${bill.delivery_address ? `<div>${esc(bill.delivery_address)}</div>` : ''}</div>
    <div class="box"><div class="muted">Order</div><div class="b">${esc(bill.order_no)} · ${TYPE[bill.order_type]}</div><div>${bill.table_name ? 'Table ' + esc(bill.table_name) : ''} ${bill.waiter_name ? '· ' + esc(bill.waiter_name) : ''}</div></div></div>
    <table><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>${lines}</table>
    <table style="width:45%;margin-left:auto;margin-top:12px">${totals.map(([k, v]) => `<tr class="tot"><td>${k}</td><td class="r">${v}</td></tr>`).join('')}
    <tr class="grand"><td>Total</td><td class="r">${money(bill.grand_total)}</td></tr>${pays.replace(/<tr class="">/g, '<tr class="tot">')}${refunds}
    ${+bill.due_amount ? `<tr class="tot"><td class="b">Balance due</td><td class="r b">${money(bill.due_amount)}</td></tr>` : ''}</table>
    ${upi}<p class="c muted" style="margin-top:28px">${esc(brand.footer_note || 'Thank you!')}</p>`
  }
  return `${head}
    <div class="c b" style="margin-top:4px">${bill.status === 'cancelled' ? '*** CANCELLED ***' : 'TAX INVOICE'}</div>
    <div class="hr"></div>
    <table>
      ${row('Bill', `<b>${esc(bill.bill_no)}</b>`)}${row('Date', dateTime(bill.created_at))}
      ${row(TYPE[bill.order_type], bill.table_name ? 'Table ' + esc(bill.table_name) : esc(bill.order_no))}
      ${bill.customer_name || bill.order_customer ? row('Guest', esc(bill.customer_name || bill.order_customer)) : ''}
      ${bill.cashier ? row('Cashier', esc(bill.cashier)) : ''}
    </table>
    ${bill.delivery_address ? `<div class="small">Deliver to: ${esc(bill.delivery_address)}</div>` : ''}
    <div class="hr"></div>
    <table><tr><th>Item</th><th class="r">Qty</th><th class="r">Amt</th></tr>${lines}</table>
    <div class="hr"></div>
    <table>${totals.map(([k, v]) => row(k, v)).join('')}</table>
    <div class="hr"></div>
    <table>${row('<span class="b lg">TOTAL</span>', `<span class="b lg">${money(bill.grand_total)}</span>`)}</table>
    <div class="hr"></div>
    <table>${pays}${refunds}${+bill.due_amount ? row('<b>Balance due</b>', `<b>${money(bill.due_amount)}</b>`) : ''}</table>
    ${+bill.points_earned ? `<div class="c small">You earned ${bill.points_earned} loyalty points!</div>` : ''}
    ${upi}
    <div class="hr"></div>
    <div class="c">${esc(brand.footer_note || 'Thank you! Visit again.')}</div>`
}

export function printBill(bill, settings = {}, brand = {}) {
  const paper = settings.paper_size === 'A4' ? 'A4' : settings.paper_size === '58mm' ? '58mm' : '80mm'
  printHtml(billHtml(bill, settings, brand), { paper, title: bill.bill_no })
}
