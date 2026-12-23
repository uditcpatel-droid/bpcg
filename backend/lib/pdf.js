/**
 * Dependency-free PDF writer (PDF 1.4, Helvetica) for the booking receipt.
 * Standard PDF fonts only cover Latin-1, so non-Latin text is transliterated and
 * the rupee sign is printed as "Rs." — the on-screen receipt keeps full local text.
 */

const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842

const MAPS = [
  [/[₹]/g, 'Rs.'],
  [/—/g, '-'],
  [/–/g, '-'],
  [/‘|’/g, "'"],
  [/“|”/g, '"'],
  [/[^\x20-\x7e\xa0-\xff]/g, ''],
]

function toLatin1(text) {
  let out = String(text ?? '')
  for (const [re, rep] of MAPS) out = out.replace(re, rep)
  return out
}

function escapeText(text) {
  return toLatin1(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function wrap(text, maxChars) {
  const words = String(text ?? '').split(/\s+/)
  const lines = []
  let current = ''
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars) {
      if (current) lines.push(current.trim())
      current = word
    } else {
      current = `${current} ${word}`
    }
  }
  if (current.trim()) lines.push(current.trim())
  return lines.length ? lines : ['']
}

class Content {
  constructor() {
    this.ops = []
  }
  fill(color) {
    this.ops.push(`${rgb(color)} rg`)
  }
  stroke(color) {
    this.ops.push(`${rgb(color)} RG`)
  }
  filledRect(x, y, w, h, color = '#15803d') {
    this.fill(color)
    this.ops.push(`${f(x)} ${f(y)} ${f(w)} ${f(h)} re f`)
    return this
  }
  line(x1, y1, x2, y2, { color = '#d1d5db', width = 0.7 } = {}) {
    this.stroke(color)
    this.ops.push(`${f(width)} w`)
    this.ops.push(`${f(x1)} ${f(y1)} m ${f(x2)} ${f(y2)} l S`)
    return this
  }
  text(x, y, value, { size = 10, bold = false, color = '#111827' } = {}) {
    this.fill(color)
    this.ops.push('BT')
    this.ops.push(`/${bold ? 'F2' : 'F1'} ${f(size)} Tf`)
    this.ops.push(`${f(x)} ${f(y)} Td`)
    this.ops.push(`(${escapeText(value)}) Tj`)
    this.ops.push('ET')
    return this
  }
  textWidth(value, size, bold) {
    // Helvetica average advance ~0.5em; good enough for right-aligned totals.
    return toLatin1(value).length * size * (bold ? 0.56 : 0.5)
  }
  toString() {
    return this.ops.join('\n')
  }
}

const f = (n) => (Math.round(Number(n) * 100) / 100).toFixed(2)
function rgb(hex) {
  const value = String(hex).replace('#', '')
  const r = parseInt(value.slice(0, 2), 16) / 255
  const g = parseInt(value.slice(2, 4), 16) / 255
  const b = parseInt(value.slice(4, 6), 16) / 255
  return `${f(r)} ${f(g)} ${f(b)}`
}

/**
 * receipt = {
 *   businessName, subtitle, bookingCode, status, issueAt,
 *   rows: [{ label, value }],
 *   totals: [{ label, value, strong? }],
 *   footerLines: [],
 *   currency?: 'Rs.'
 * }
 */
export function buildReceiptPdf(receipt) {
  const c = new Content()
  const marginX = 48
  const contentWidth = PAGE_WIDTH - marginX * 2
  let y = PAGE_HEIGHT - 64

  // Header band
  c.filledRect(marginX, y, contentWidth, 56, '#15803d')
  c.text(marginX + 16, y + 22, receipt.businessName || 'Cricket Ground Booking', {
    size: 15,
    bold: true,
    color: '#ffffff',
  })
  c.text(marginX + 16, y + 6, receipt.subtitle || 'Booking receipt', { size: 9, color: '#dcfce7' })
  c.text(PAGE_WIDTH - marginX - 130, y + 22, 'OFFICIAL RECEIPT', { size: 10, bold: true, color: '#ffffff' })
  y -= 84

  c.text(marginX, y, `Booking ID: ${receipt.bookingCode}`, { size: 13, bold: true })
  y -= 18
  c.text(marginX, y, `Status: ${receipt.status ?? ''}   |   Issued: ${receipt.issueAt ?? ''}`, {
    size: 9,
    color: '#4b5563',
  })
  y -= 16
  c.line(marginX, y, PAGE_WIDTH - marginX, y, { color: '#15803d', width: 1 })
  y -= 26

  for (const row of receipt.rows ?? []) {
    c.text(marginX, y, row.label, { size: 9.5, color: '#6b7280' })
    const valueLines = wrap(row.value, 46)
    valueLines.forEach((line, index) => {
      c.text(marginX + 170, y - index * 13, line, { size: 10, bold: index === 0 })
    })
    y -= Math.max(18, valueLines.length * 14 + 4)
  }

  y -= 6
  const totalRows = receipt.totals?.length ?? 0
  c.filledRect(marginX, y - 8 - totalRows * 18, contentWidth, totalRows * 18 + 20, '#f1f5f9')
  y -= 6
  for (const total of receipt.totals ?? []) {
    const value = `${receipt.currency === 'INR' || !receipt.currency ? 'Rs. ' : ''}${total.value}`
    c.text(marginX + 12, y - 14, total.label, { size: total.strong ? 11 : 9.5, bold: total.strong })
    c.text(PAGE_WIDTH - marginX - 12 - c.textWidth(value, total.strong ? 12 : 10, total.strong), y - 14, value, {
      size: total.strong ? 12 : 10,
      bold: true,
      color: total.strong ? '#15803d' : '#111827',
    })
    if (total.strong) c.line(marginX + 12, y - 4, PAGE_WIDTH - marginX - 12, y - 4, { color: '#cbd5e1' })
    y -= 18
  }

  y -= 30
  const footer = (receipt.footerLines ?? []).flatMap((line) => wrap(line, 92))
  footer.forEach((line) => {
    c.text(marginX, y, line, { size: 8.5, color: '#6b7280' })
    y -= 12
  })

  y -= 16
  c.line(marginX, y, PAGE_WIDTH - marginX, y)
  c.text(marginX, y - 14, receipt.thanks ?? 'Thank you for booking with us. Play safe, have fun!', {
    size: 9,
    bold: true,
    color: '#15803d',
  })
  c.text(PAGE_WIDTH - marginX - 150, y - 14, 'This is a computer generated receipt.', { size: 8, color: '#9ca3af' })

  return finalizePdf(c.toString())
}

function finalizePdf(stream) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
  ]

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
  const offsets = []
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'))
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`
  })
  const xrefStart = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}
