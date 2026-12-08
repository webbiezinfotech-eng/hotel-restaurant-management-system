/**
 * Export tabular data to Excel (.xlsx) or PDF.
 *   columns: [{ key, label, money?: bool, align? }]
 * Libraries are loaded on demand so they don't slow down the first page load.
 */
const cell = (row, c) => {
  const v = typeof c.value === 'function' ? c.value(row) : row[c.key]
  return v === null || v === undefined ? '' : v
}

export async function exportExcel({ title, columns, rows, filename, summary }) {
  const XLSX = await import('xlsx')
  const data = [columns.map(c => c.label)]
  rows.forEach(r => data.push(columns.map(c => {
    const v = cell(r, c)
    return c.money || c.number ? Number(v) || 0 : v
  })))
  if (summary?.length) { data.push([]); summary.forEach(([k, v]) => data.push([k, v])) }
  const ws = XLSX.utils.aoa_to_sheet(data)
  ws['!cols'] = columns.map(c => ({ wch: Math.max(10, Math.min(40, (c.label || '').length + 6)) }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, (title || 'Report').slice(0, 30).replace(/[\\/?*[\]:]/g, ''))
  XLSX.writeFile(wb, `${filename || title || 'report'}.xlsx`)
}

export async function exportPdf({ title, subtitle, columns, rows, filename, summary, business, landscape }) {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default
  const doc = new jsPDF({ orientation: landscape || columns.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' })
  const fmt = v => (typeof v === 'number' ? v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(v))
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14)
  doc.text(business || '', 40, 40)
  doc.setFontSize(11); doc.text(title || 'Report', 40, 58)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(110)
  doc.text(subtitle || `Generated ${new Date().toLocaleString('en-IN')}`, 40, 72)
  doc.setTextColor(0)
  autoTable(doc, {
    startY: 84,
    head: [columns.map(c => c.label)],
    body: rows.map(r => columns.map(c => {
      const v = cell(r, c)
      return c.money ? fmt(Number(v) || 0) : String(v)
    })),
    styles: { fontSize: 8.5, cellPadding: 4 },
    headStyles: { fillColor: [24, 24, 27], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [247, 247, 245] },
    columnStyles: Object.fromEntries(columns.map((c, i) => [i, { halign: c.money || c.number || c.align === 'right' ? 'right' : 'left' }])),
    margin: { left: 40, right: 40 },
  })
  if (summary?.length) {
    let y = doc.lastAutoTable.finalY + 18
    doc.setFontSize(9.5)
    summary.forEach(([k, v]) => {
      doc.setFont('helvetica', 'normal'); doc.text(String(k), 40, y)
      doc.setFont('helvetica', 'bold'); doc.text(typeof v === 'number' ? fmt(v) : String(v), 220, y)
      y += 14
    })
  }
  doc.save(`${filename || title || 'report'}.pdf`)
}
