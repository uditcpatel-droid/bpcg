export const IST_TIME_ZONE = 'Asia/Kolkata'

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

/** Returns the current IST date/time broken into parts (works in any server timezone). */
export function istParts(date = new Date()) {
  const parts = Object.fromEntries(partsFormatter.formatToParts(date).map((p) => [p.type, p.value]))
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}`,
    hours: Number(parts.hour === '24' ? '00' : parts.hour),
    minutes: Number(parts.minute),
    seconds: Number(parts.second),
  }
}

export function todayIST(date = new Date()) {
  return istParts(date).date
}

export function addDays(dateStr, days) {
  const base = fromISO(dateStr)
  base.setUTCDate(base.getUTCDate() + days)
  return toISO(base)
}

export function fromISO(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function toISO(date) {
  return date.toISOString().slice(0, 10)
}

/** 0 = Sunday ... 6 = Saturday, for a YYYY-MM-DD string (timezone safe). */
export function dayOfWeek(dateStr) {
  return fromISO(dateStr).getUTCDay()
}

export function isWeekend(dateStr) {
  const dow = dayOfWeek(dateStr)
  return dow === 0 || dow === 6
}

export const WEEKDAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function toMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number)
  return h * 60 + (m ?? 0)
}

export function fromMinutes(total) {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** "06:30" -> "6:30 AM" */
export function prettyTime(hhmm) {
  const mins = toMinutes(hhmm)
  const h24 = Math.floor(mins / 60)
  const m = mins % 60
  const suffix = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`
}

export function prettyRange(start, end) {
  return `${prettyTime(start)} – ${prettyTime(end)}`
}

export function prettyDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dow = dayOfWeek(dateStr)
  return `${WEEKDAY_LABELS[dow].slice(0, 3)}, ${String(d).padStart(2, '0')} ${[
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ][m - 1]} ${y}`
}

/** Converts an IST date + HH:MM into a UTC Date. */
export function istToUtc(dateStr, hhmm) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const [h, min] = String(hhmm).split(':').map(Number)
  // IST is UTC+5:30 and has no DST.
  return new Date(Date.UTC(y, m - 1, d, h - 5, (min ?? 0) - 30))
}

export function rupees(amount) {
  const value = Math.round(Number(amount) || 0)
  return `₹${value.toLocaleString('en-IN')}`
}

/**
 * Builds the bookable hourly start slots for one ground on one date.
 * Both morning and night allow picking 1..maxHours inside their respective windows.
 */
export function buildSlots({ settings, date, groundPricing }) {
  const slots = []
  const morningStart = toMinutes(settings.morningWindow.start)
  const morningEnd = toMinutes(settings.morningWindow.end)
  for (let start = morningStart; start < morningEnd; start += 60) {
    slots.push({
      id: `morning-${fromMinutes(start)}`,
      session: 'morning',
      startTime: fromMinutes(start),
      endTime: fromMinutes(Math.min(start + 60, morningEnd)),
      hours: 1,
      maxHours: Math.floor((morningEnd - start) / 60),
    })
  }
  const nightStart = toMinutes(settings.nightWindow.start)
  const nightEnd = toMinutes(settings.nightWindow.end)
  for (let start = nightStart; start < nightEnd; start += 60) {
    slots.push({
      id: `night-${fromMinutes(start)}`,
      session: 'night',
      startTime: fromMinutes(start),
      endTime: fromMinutes(Math.min(start + 60, nightEnd)),
      hours: 1,
      maxHours: Math.floor((nightEnd - start) / 60),
    })
  }
  return slots
}

export function overlaps(aStart, aEnd, bStart, bEnd) {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd)
}
