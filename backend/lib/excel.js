import { zipSync, strToU8 } from 'fflate'
import { GROUND_LABELS } from './defaults.js'
import { prettyRange } from './time.js'

const escapeXml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')

function columnLetter(index) {
  let n = index + 1
  let out = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    out = String.fromCharCode(65 + rem) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

function cell({ ref, value, type, style }) {
  if (value === null || value === undefined || value === '') return `<c r="${ref}"${style ? ` s="${style}"` : ''}/>`
  if (type === 'number') {
    const num = Number(value)
    if (!Number.isFinite(num)) return `<c r="${ref}"/>`
    return `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${num}</v></c>`
  }
  if (type === 'date') {
    return `<c r="${ref}"${style ? ` s="${style}"` : ''}><is><t>${escapeXml(value)}</t></is></c>`
  }
  return `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
}

function sheetXml({ columns, rows }) {
  const lines = []
  lines.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>')
  lines.push(
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr/><sheetData>',
  )
  const headerRow = columns
    .map((col, i) => cell({ ref: `${columnLetter(i)}1`, value: col.header, type: 'string', style: 1 }))
    .join('')
  lines.push(`<row r="1" ht="18" customHeight="1">${headerRow}</row>`)
  rows.forEach((row, rowIndex) => {
    const r = rowIndex + 2
    const cells = columns
      .map((col, i) =>
        cell({
          ref: `${columnLetter(i)}${r}`,
          value: typeof col.value === 'function' ? col.value(row) : row[col.key],
          type: col.type ?? 'string',
          style: col.style,
        }),
      )
      .join('')
    lines.push(`<row r="${r}">${cells}</row>`)
  })
  lines.push('</sheetData><autoFilter ref="A1:' + `${columnLetter(columns.length - 1)}${rows.length + 1}` + '"/></worksheet>')
  return lines.join('')
}

const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF15803D"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="6" fontId="0" fillId="0" borderId="0" xfId="0"/>
</cellXfs>
</styleSheet>`

/**
 * Builds a real .xlsx (OOXML) without any heavy dependency.
 * sheets: [{ name, columns: [{ header, key, value?, type? }], rows }]
 */
export function buildWorkbook({ sheets, title = 'Report' }) {
  const usedSheets = sheets.slice(0, 10)
  const workbookSheets = usedSheets
    .map(
      (sheet, i) =>
        `<sheet name="${escapeXml(sheet.name).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join('')

  const workbookRels = usedSheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('')

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${usedSheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`

  const timestamp = new Date().toISOString().replace(/\.\d+Z$/, 'Z')
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${escapeXml(title)}</dc:title><dc:creator>BPCG Cricket Ground</dc:creator>
<dcterms:created xsi:type="dcterms:W3CDTF">${timestamp}</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">${timestamp}</dcterms:modified>
</cp:coreProperties>`

  const app = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>BPCG Booking App</Application></Properties>`

  const files = {
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rootRels),
    'docProps/core.xml': strToU8(core),
    'docProps/app.xml': strToU8(app),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${workbookSheets}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${workbookRels}<Relationship Id="rId${usedSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    'xl/styles.xml': strToU8(stylesXml),
  }

  usedSheets.forEach((sheet, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(sheet))
  })

  return zipSync(files, { level: 6 })
}

export const BOOKING_COLUMNS = [
  { header: 'Booking ID', key: 'bookingCode' },
  { header: 'Date', key: 'date' },
  { header: 'Day', key: 'dayType' },
  { header: 'Ground', key: 'groundLabel' },
  { header: 'Session', key: 'session' },
  { header: 'Slot', key: 'slotLabel' },
  { header: 'Hours', key: 'hours', type: 'number' },
  { header: 'Customer Name', key: 'name' },
  { header: 'Phone', key: 'phone' },
  { header: 'Email', key: 'email' },
  { header: 'Amount', key: 'totalAmount', type: 'number', style: 2 },
  { header: 'Paid', key: 'amountPaid', type: 'number', style: 2 },
  { header: 'Balance', key: 'balance', type: 'number', style: 2 },
  { header: 'Payment Status', key: 'paymentStatus' },
  { header: 'Booking Status', key: 'status' },
  { header: 'Payment ID', key: 'paymentId' },
  { header: 'Source', key: 'source' },
  { header: 'Notes', key: 'notes' },
  { header: 'Created At', key: 'createdAt' },
]

/** Flattens booking documents into the reporting shape. */
export function bookingsToRows(bookings) {
  return bookings.map((b) => ({
    bookingCode: b.bookingCode,
    date: b.date,
    dayType: b.pricingSnapshot?.dayType ?? '',
    groundLabel: GROUND_LABELS[b.ground] ?? b.ground,
    session: b.session,
    slotLabel: prettyRange(b.startTime, b.endTime),
    hours: b.hours,
    name: b.customer?.name,
    phone: b.customer?.phone,
    email: b.customer?.email ?? '',
    totalAmount: b.totalAmount,
    amountPaid: b.amountPaid ?? 0,
    balance: (b.totalAmount ?? 0) - (b.amountPaid ?? 0),
    paymentStatus: b.paymentStatus,
    status: b.status,
    paymentId: b.razorpay?.paymentId ?? '',
    source: b.source,
    notes: b.customer?.notes ?? '',
    createdAt: b.createdAt ? new Date(b.createdAt).toISOString().slice(0, 16).replace('T', ' ') : '',
  }))
}

export function revenueByMonth(bookings) {
  const map = new Map()
  for (const b of bookings) {
    if (!['confirmed', 'completed', 'cancel_requested'].includes(b.status)) continue
    const month = String(b.date).slice(0, 7)
    const entry = map.get(month) ?? { month, bookings: 0, gross: 0, collected: 0, balance: 0 }
    entry.bookings += 1
    entry.gross += b.totalAmount ?? 0
    entry.collected += b.amountPaid ?? 0
    entry.balance += (b.totalAmount ?? 0) - (b.amountPaid ?? 0)
    map.set(month, entry)
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month))
}

export const MONTHLY_COLUMNS = [
  { header: 'Month', key: 'month' },
  { header: 'Bookings', key: 'bookings', type: 'number' },
  { header: 'Gross Amount', key: 'gross', type: 'number', style: 2 },
  { header: 'Collected', key: 'collected', type: 'number', style: 2 },
  { header: 'Balance Pending', key: 'balance', type: 'number', style: 2 },
]
