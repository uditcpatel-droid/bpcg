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
  const h24 = Math.floor(mins / 60) % 24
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
 * Converts a session window ({ start, end }) into same-day [startMin, endMin] segments.
 * Supports normal windows (06:00–18:00), full-day (00:00–24:00), and overnight
 * wrap-around windows (e.g. 18:00–06:00 -> [00:00–06:00, 18:00–24:00]).
 */
export function windowSegments(window) {
  const start = Math.max(0, Math.min(1440, toMinutes(window?.start ?? '00:00')))
  const end = Math.max(0, Math.min(1440, toMinutes(window?.end ?? '24:00')))
  if (start === end) return [{ start: 0, end: 1440 }]
  if (end > start) return [{ start, end }]
  const segs = []
  if (end > 0) segs.push({ start: 0, end })
  if (start < 1440) segs.push({ start, end: 1440 })
  return segs
}

/** Merges morning + night windows and returns total open hours per day (0–24). */
export function windowCoverageHours(morningWindow, nightWindow) {
  const segs = [...windowSegments(morningWindow), ...windowSegments(nightWindow)].sort(
    (a, b) => a.start - b.start,
  )
  const merged = []
  for (const seg of segs) {
    const last = merged[merged.length - 1]
    if (last && seg.start <= last.end) last.end = Math.max(last.end, seg.end)
    else merged.push({ ...seg })
  }
  const minutes = merged.reduce((sum, s) => sum + Math.max(0, s.end - s.start), 0)
  return Number((minutes / 60).toFixed(1))
}

export function isFull24Hours(morningWindow, nightWindow) {
  return windowCoverageHours(morningWindow, nightWindow) >= 24
}

/**
 * Builds the bookable hourly start slots for one ground on one date.
 * Both morning and night allow picking 1..maxHours inside each same-day segment.
 */
export function buildSlots({ settings, date, groundPricing }) {
  const slots = []
  for (const session of ['morning', 'night']) {
    const window = session === 'morning' ? settings.morningWindow : settings.nightWindow
    const segments = windowSegments(window)
    for (const seg of segments) {
      for (let start = seg.start; start < seg.end; start += 60) {
        slots.push({
          id: `${session}-${fromMinutes(start)}`,
          session,
          startTime: fromMinutes(start),
          endTime: fromMinutes(Math.min(start + 60, seg.end)),
          hours: 1,
          maxHours: Math.floor((seg.end - start) / 60),
        })
      }
    }
  }
  return slots
}

export function overlaps(aStart, aEnd, bStart, bEnd) {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd)
}
