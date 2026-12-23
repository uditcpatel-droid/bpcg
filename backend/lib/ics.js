import { istToUtc } from './time.js'

const stamp = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

function escapeIcs(text) {
  return String(text ?? '')
    .replace(/[\\;,]/g, (m) => `\\${m}`)
    .replace(/\r?\n/g, '\\n')
}

function fold(line) {
  // RFC 5545: lines are max 75 octets
  const bytes = Buffer.from(line, 'utf8')
  if (bytes.length <= 75) return line
  const out = []
  let current = ''
  for (const char of line) {
    if (Buffer.byteLength(current + char, 'utf8') > 73) {
      out.push(current)
      current = ' '
    }
    current += char
  }
  out.push(current)
  return out.join('\r\n')
}

export function buildBookingIcs({ booking, businessName }) {
  const start = istToUtc(booking.date, booking.startTime)
  const end = istToUtc(booking.date, booking.endTime)
  const description = [
    `Booking ID: ${booking.bookingCode}`,
    `Ground: ${booking.groundLabel ?? booking.ground}`,
    `Customer: ${booking.customer?.name}`,
    `Amount: ${booking.totalAmount} (paid ${booking.amountPaid})`,
  ].join('\\n')

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BPCG Cricket Ground//Booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.bookingCode}@bpcg-cricket-ground`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeIcs(`Cricket – ${businessName ?? 'BPCG'} (${booking.bookingCode})`)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    `LOCATION:${escapeIcs(businessName ?? 'BPCG Cricket Ground')}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT1H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs('Cricket booking starts in 1 hour')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n')
}
