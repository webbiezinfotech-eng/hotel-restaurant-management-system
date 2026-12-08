/**
 * Hotel print templates — tax invoice, booking confirmation, guest registration card (A4).
 */
import { printHtml, esc } from '../core/print'
import { money, date, dateTime, time, titleCase } from '../core/format'
import { qrSvg } from '../core/qr'
import { fileUrl } from '../core/api'

const head = (brand, title, right) => `
  <div class="head">
    <div>${brand.logo ? `<img class="logo" src="${fileUrl(brand.logo)}"/>` : ''}<h2>${esc(brand.business_name || '')}</h2>
      <div class="muted">${esc(brand.address || '')}</div><div class="muted">${esc(brand.phone || '')}${brand.email ? ' · ' + esc(brand.email) : ''}</div>
      ${brand.gstin ? `<div class="muted">GSTIN: <b>${esc(brand.gstin)}</b></div>` : ''}</div>
    <div class="r"><h1 style="font-size:22px;letter-spacing:.02em">${title}</h1>${right}</div>
  </div>`

const guestBox = b => `
  <div class="box"><div class="muted">Guest</div><div class="b" style="font-size:14px">${esc(b.guest_name)}</div>
    <div>${esc(b.guest_phone || '')}${b.guest_email ? ' · ' + esc(b.guest_email) : ''}</div>
    ${b.guest_address || b.guest_city ? `<div>${esc([b.guest_address, b.guest_city].filter(Boolean).join(', '))}</div>` : ''}
    ${b.company ? `<div>${esc(b.company)}${b.guest_gstin ? ' · GSTIN ' + esc(b.guest_gstin) : ''}</div>` : ''}</div>`

const stayBox = b => `
  <div class="box"><div class="muted">Stay</div>
    <div><b>Room ${esc(b.room_no || '—')}</b> · ${esc(b.room_type || '')}</div>
    <div>${date(b.check_in_date)} → ${date(b.check_out_date)} · ${b.folio.nights} night${b.folio.nights > 1 ? 's' : ''}</div>
    <div>${b.adults} adult${b.adults > 1 ? 's' : ''}${+b.children ? `, ${b.children} child` : ''} · Booking ${esc(b.booking_no)}</div></div>`

export function invoiceHtml(b, settings = {}, brand = {}) {
  const f = b.folio
  const inv = b.invoice
  const nightly = (+b.rate_per_night).toFixed(2)
  const lines = [
    [`Room charges — ${f.nights} night × ${money(nightly)}`, settings.sac_code || '996311', f.room_charges],
    +f.extra_person_charges ? [`Extra person charges`, '', f.extra_person_charges] : null,
    +f.discount ? ['Discount', '', -f.discount] : null,
    ...b.charges.filter(c => !+c.is_void).map(c => [`${esc(c.description)}${+c.qty !== 1 ? ` (${+c.qty} × ${money(c.rate)})` : ''} <span class="muted">· ${date(c.charge_date)}</span>`, '', +c.amount]),
    +f.cancellation_charge ? ['Cancellation / no-show charge', '', f.cancellation_charge] : null,
  ].filter(Boolean)
  const pays = b.payments.map(p => `<tr class="tot"><td>${p.kind === 'refund' ? 'Refund' : titleCase(p.kind)} · ${titleCase(p.mode)} <span class="muted">${dateTime(p.paid_at)}</span></td><td class="r">${p.kind === 'refund' ? '−' : ''}${money(p.amount)}</td></tr>`).join('')
  const upi = settings.upi_id && f.balance > 0 ? `<div style="margin-top:14px">${qrSvg(`upi://pay?pa=${settings.upi_id}&pn=${encodeURIComponent(brand.business_name || '')}&am=${f.balance.toFixed(2)}&cu=INR&tn=${b.booking_no}`, { px: 110 })}<div class="muted">Scan to pay ${money(f.balance)}</div></div>` : ''
  return `
    ${head(brand, inv ? 'TAX INVOICE' : 'PROFORMA BILL', `<div class="b" style="margin-top:6px">${inv ? esc(inv.invoice_no) : esc(b.booking_no)}</div><div class="muted">${dateTime(inv?.created_at || new Date())}</div>`)}
    <div class="grid2">${guestBox(b)}${stayBox(b)}</div>
    <table><tr><th>Description</th><th>SAC</th><th class="r">Amount</th></tr>
      ${lines.map(([d, sac, a]) => `<tr><td>${d}</td><td class="muted">${sac}</td><td class="r">${a < 0 ? '−' + money(-a) : money(a)}</td></tr>`).join('')}
    </table>
    <div style="display:flex;justify-content:space-between;gap:24px;margin-top:12px">
      <div style="flex:1">${upi}<p class="muted" style="margin-top:14px;font-size:11px">${esc(settings.invoice_terms || '')}</p></div>
      <table style="width:46%">
        <tr class="tot"><td>Taxable value</td><td class="r">${money(f.room_taxable + f.service_charges + f.cancellation_charge)}</td></tr>
        ${+f.room_tax ? `<tr class="tot"><td>GST on room @ ${f.room_tax_rate}%</td><td class="r">${money(f.room_tax)}</td></tr>` : ''}
        ${+f.service_tax ? `<tr class="tot"><td>GST on services</td><td class="r">${money(f.service_tax)}</td></tr>` : ''}
        ${+f.total_tax ? `<tr class="tot"><td class="muted">(CGST ${money(f.cgst)} + SGST ${money(f.sgst)})</td><td></td></tr>` : ''}
        ${+f.round_off ? `<tr class="tot"><td>Round off</td><td class="r">${money(f.round_off)}</td></tr>` : ''}
        <tr class="grand"><td>Total</td><td class="r">${money(f.grand_total)}</td></tr>
        ${pays}
        <tr class="grand"><td>${f.balance > 0.009 ? 'Balance due' : f.balance < -0.009 ? 'Refund due' : 'Paid in full'}</td><td class="r">${money(Math.abs(f.balance))}</td></tr>
      </table>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:48px" class="muted"><span>Guest signature</span><span>For ${esc(brand.business_name || '')}</span></div>
    <p class="c muted" style="margin-top:24px">${esc(brand.footer_note || '')}</p>`
}

export const printInvoice = (b, settings, brand) => printHtml(invoiceHtml(b, settings, brand), { paper: 'A4', title: b.invoice?.invoice_no || b.booking_no })

export function printConfirmation(b, settings = {}, brand = {}) {
  const f = b.folio
  const body = `
    ${head(brand, 'BOOKING CONFIRMATION', `<div class="b" style="margin-top:6px">${esc(b.booking_no)}</div><div class="tag" style="margin-top:6px">${titleCase(b.status)}</div>`)}
    <p style="font-size:14px">Dear ${esc(b.guest_name)}, thank you for choosing ${esc(brand.business_name || 'us')}. Your reservation details are below.</p>
    <div class="grid2">${guestBox(b)}${stayBox(b)}</div>
    <table>
      <tr><th>Details</th><th class="r"></th></tr>
      <tr><td>Check-in</td><td class="r">${date(b.check_in_date)} from ${settings.check_in_time || '12:00'}</td></tr>
      <tr><td>Check-out</td><td class="r">${date(b.check_out_date)} by ${settings.check_out_time || '11:00'}</td></tr>
      <tr><td>Tariff</td><td class="r">${money(b.rate_per_night)} per night${+b.extra_adults ? ` + ${b.extra_adults} extra adult × ${money(b.extra_adult_rate)}` : ''}</td></tr>
      ${b.meal_plan ? `<tr><td>Meal plan</td><td class="r">${esc(b.meal_plan)}</td></tr>` : ''}
      ${b.special_requests ? `<tr><td>Special requests</td><td class="r">${esc(b.special_requests)}</td></tr>` : ''}
      <tr><td>Estimated total (incl. GST)</td><td class="r b">${money(f.grand_total)}</td></tr>
      <tr><td>Advance received</td><td class="r">${money(f.paid)}</td></tr>
      <tr><td class="b">Balance payable at the hotel</td><td class="r b">${money(Math.max(0, f.balance))}</td></tr>
    </table>
    <div class="box" style="margin-top:16px"><div class="b">Cancellation policy</div><div class="muted">${esc(settings.cancellation_policy || '')}</div></div>
    <p class="muted" style="margin-top:12px">${esc(settings.invoice_terms || '')}</p>`
  printHtml(body, { paper: 'A4', title: `Confirmation ${b.booking_no}` })
}

export function printRegistrationCard(b, settings = {}, brand = {}) {
  const row = (k, v) => `<tr><td class="muted" style="width:32%">${k}</td><td>${v || '&nbsp;'}</td></tr>`
  const body = `
    ${head(brand, 'GUEST REGISTRATION CARD', `<div class="b" style="margin-top:6px">${esc(b.booking_no)}</div><div class="muted">Room ${esc(b.room_no || '—')}</div>`)}
    <table>
      ${row('Guest name', `<b>${esc(b.guest_name)}</b>`)}${row('Mobile / Email', esc([b.guest_phone, b.guest_email].filter(Boolean).join(' · ')))}
      ${row('Address', esc([b.guest_address, b.guest_city].filter(Boolean).join(', ')))}${row('Nationality', esc(b.nationality || ''))}
      ${row('ID proof', esc([b.id_type, b.id_number].filter(Boolean).join(' · ')))}${row('Company / GSTIN', esc([b.company, b.guest_gstin].filter(Boolean).join(' · ')))}
      ${row('Arrival', `${date(b.check_in_date)} ${b.actual_check_in ? time(b.actual_check_in) : ''}`)}${row('Departure', date(b.check_out_date))}
      ${row('Persons', `${b.adults} adult(s), ${b.children} child(ren)`)}${row('Arriving from', esc(b.arriving_from || ''))}
      ${row('Purpose of visit', esc(b.purpose || ''))}${row('Vehicle no.', esc(b.vehicle_no || ''))}
      ${row('Tariff', `${money(b.rate_per_night)} / night · ${esc(b.meal_plan || 'EP')}`)}
    </table>
    ${b.companions.length ? `<h3 style="margin:16px 0 6px;font-size:13px">Accompanying guests</h3><table><tr><th>Name</th><th>Age</th><th>Relation</th><th>ID</th></tr>${b.companions.map(c => `<tr><td>${esc(c.name)}</td><td>${c.age || ''}</td><td>${esc(c.relation || '')}</td><td>${esc([c.id_type, c.id_number].filter(Boolean).join(' '))}</td></tr>`).join('')}</table>` : ''}
    <p class="muted" style="margin-top:18px;font-size:11px">I agree to abide by the rules of the property. Check-out time is ${settings.check_out_time || '11:00'}. The management is not responsible for valuables not deposited at the front desk.</p>
    <div style="display:flex;justify-content:space-between;margin-top:56px" class="muted"><span>Guest signature</span><span>Front desk</span></div>`
  printHtml(body, { paper: 'A4', title: `GRC ${b.booking_no}` })
}
