import {
  buildSlots,
  fromMinutes,
  istParts,
  isWeekend,
  overlaps,
  prettyDate,
  prettyRange,
  rupees,
  toMinutes,
  todayIST,
  addDays,
  windowSegments,
} from './time.js'
import { getSettings, getPricing, getSpecialRates, occupiedRanges, listBlocked } from './repo.js'
import { GROUND_LABELS } from './defaults.js'

export const INR = 'INR'

function round(value) {
  return Math.round(Number(value) || 0)
}

function resolveRates({ pricing, special, ground, date, session }) {
  const groundRate = pricing[ground]
  if (session === 'morning') {
    const weekend = isWeekend(date)
    const base = weekend ? groundRate.weekendMorning : groundRate.weekdayMorning
    return {
      kind: weekend ? 'weekend_morning' : 'weekday_morning',
      label: weekend ? 'Weekend morning (per block)' : 'Weekday morning (per block)',
      ratePerUnit: special?.morning ?? base,
      dayType: weekend ? 'weekend' : 'weekday',
      specialApplied: special?.morning != null,
    }
  }
  return {
    kind: 'night_hourly',
    label: 'Night (per hour)',
    ratePerUnit: special?.nightPerHour ?? groundRate.nightPerHour,
    dayType: isWeekend(date) ? 'weekend' : 'weekday',
    specialApplied: special?.nightPerHour != null,
  }
}

function specialForDate(specials, ground) {
  return specials.find((s) => s.ground === ground) ?? specials.find((s) => s.ground === 'both') ?? null
}

/** How much the customer must pay online right now, per the admin's payment settings. */
export function dueNowFor(total, settings, paymentChoice) {
  const payment = settings?.payment ?? {}
  const roundedTotal = round(total)
  if (payment.mode !== 'advance') return roundedTotal
  const allowChoice = payment.allowCustomerChoice !== false
  if (paymentChoice === 'full' && allowChoice) return roundedTotal
  const due =
    payment.advanceType === 'fixed'
      ? round(payment.advanceValue)
      : round((roundedTotal * Number(payment.advanceValue || 0)) / 100)
  return Math.max(0, Math.min(due, roundedTotal))
}

/**
 * The single source of truth for money. Always called on the server; the browser
 * never sends a price.
 */
export async function computeQuote({ ground, date, session, startTime, hours, paymentChoice, allowPast = false }) {
  const errors = []
  if (!GROUND_LABELS[ground]) errors.push('Unknown ground')
  if (!['morning', 'night'].includes(session)) errors.push('Unknown session')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date ?? ''))) errors.push('Invalid date')
  if (errors.length) return { ok: false, errors }

  const [settings, pricing, specials] = await Promise.all([
    getSettings(),
    getPricing(),
    getSpecialRates(date),
  ])
  const groundPricing = pricing[ground]
  if (!groundPricing) return { ok: false, errors: ['Pricing not configured for this ground'] }

  const blockHours = Number(groundPricing.blockHours || settings.morningBlockHours || 3)
  const requestedHours = Number(hours) || (session === 'morning' ? blockHours : 1)
  const window = session === 'morning' ? settings.morningWindow : settings.nightWindow
  const segments = windowSegments(window)
  const startM = toMinutes(startTime ?? window.start)
  const effectiveHours = session === 'morning' ? requestedHours : Math.min(requestedHours, 24)
  const endM = startM + effectiveHours * 60
  const matchingSeg = segments.find((seg) => startM >= seg.start && startM < seg.end)
  const endTime = fromMinutes(Math.min(endM, matchingSeg ? matchingSeg.end : Math.min(endM, 1440)))

  if (!matchingSeg) {
    errors.push(`Start time is outside the ${session} window (${window.start}–${window.end})`)
  } else if (endM > matchingSeg.end) {
    errors.push(`This slot runs past the ${session} window (${window.start}–${window.end})`)
  }
  if (!allowPast) {
    if (date < todayIST()) errors.push('Past dates cannot be booked')
    if (date > addDays(todayIST(), Number(settings.maxAdvanceDays || 60))) {
      errors.push('Date is beyond the allowed advance booking window')
    }
    const now = istParts()
    if (date === now.date && startM <= toMinutes(now.time)) {
      errors.push('This slot has already started')
    }
  }
  if (errors.length) return { ok: false, errors }

  const special = specialForDate(specials, ground)
  const rate = resolveRates({ pricing, special, ground, date, session })
  const billableUnits = session === 'morning' ? effectiveHours / blockHours : effectiveHours
  const perHourRate = round(session === 'morning' ? rate.ratePerUnit / blockHours : rate.ratePerUnit)
  const total = round(rate.ratePerUnit * billableUnits)

  const payment = settings.payment ?? {}
  const allowCustomerChoice = payment.allowCustomerChoice !== false
  const advanceAmount = dueNowFor(total, settings, 'advance')
  const canChoosePaymentPlan =
    payment.mode === 'advance' && allowCustomerChoice && advanceAmount > 0 && advanceAmount < total
  const effectiveMode =
    payment.mode !== 'advance'
      ? 'full'
      : paymentChoice === 'full' && allowCustomerChoice
        ? 'full'
        : advanceAmount >= total
          ? 'full'
          : 'advance'
  const amountDueNow = effectiveMode === 'full' ? total : advanceAmount
  const dueLabel =
    effectiveMode === 'advance'
      ? `Booking amount (${payment.advanceType === 'fixed' ? rupees(payment.advanceValue) : `${payment.advanceValue}%`})`
      : 'Full payment'

  return {
    ok: errors.length === 0,
    errors,
    currency: INR,
    ground,
    groundLabel: GROUND_LABELS[ground],
    date,
    dateLabel: prettyDate(date),
    dayType: rate.dayType,
    session,
    startTime: fromMinutes(startM),
    endTime,
    hours: effectiveHours,
    blockHours,
    units: billableUnits,
    ratePerUnit: perHourRate,
    blockRate: session === 'morning' ? rate.ratePerUnit : null,
    rateLabel:
      session === 'morning'
        ? `${rate.dayType === 'weekend' ? 'Weekend morning' : 'Weekday morning'} (per hour · ${rupees(rate.ratePerUnit)} / ${blockHours} hrs)`
        : 'Night (per hour)',
    specialApplied: rate.specialApplied,
    specialLabel: special?.label ?? null,
    total,
    amountDueNow,
    advanceAmount,
    fullAmount: total,
    canChoosePaymentPlan,
    allowCustomerChoice,
    balance: total - amountDueNow,
    dueLabel,
    paymentMode: effectiveMode,
  }
}

/**
 * Slots for one ground + date, with live price and availability.
 * Already booked / locked / blocked slots come back unavailable.
 */
export async function getAvailability({ ground, date, slotToken }) {
  const [settings, pricing, specials, occupied] = await Promise.all([
    getSettings(),
    getPricing(),
    getSpecialRates(date),
    occupiedRanges(ground, date),
  ])
  const taken = [...occupied.bookings, ...occupied.locks]
  const blocked = await listBlocked({ date, ground })
  const now = istParts()
  const special = specialForDate(specials, ground)

  const baseSlots = buildSlots({ settings, date, groundPricing: pricing[ground] })
  const blockHours = Number(pricing[ground].blockHours || settings.morningBlockHours || 3)

  const slots = []
  for (const slot of baseSlots) {
    const rate = resolveRates({ pricing, special, ground, date, session: slot.session })
    const window = slot.session === 'morning' ? settings.morningWindow : settings.nightWindow
    const segments = windowSegments(window)
    const slotStartM = toMinutes(slot.startTime)
    const seg = segments.find((s) => slotStartM >= s.start && slotStartM < s.end)
    const segEnd = seg ? seg.end : 1440
    const durations = Array.from({ length: slot.maxHours }, (_, i) => i + 1)

    for (const hours of durations) {
      const endTime = fromMinutes(toMinutes(slot.startTime) + hours * 60)
      if (toMinutes(endTime) > segEnd) continue
      const clash = taken.find(
        (t) => overlaps(slot.startTime, endTime, t.startTime, t.endTime) && t.slotToken !== slotToken,
      )
      const blockClash = blocked.find((b) => overlaps(slot.startTime, endTime, b.startTime, b.endTime))
      const started =
        date < now.date || (date === now.date && toMinutes(slot.startTime) <= toMinutes(now.time))
      const billableUnits = slot.session === 'morning' ? hours / blockHours : hours
      const perHourRate = round(slot.session === 'morning' ? rate.ratePerUnit / blockHours : rate.ratePerUnit)
      slots.push({
        id: `${slot.session}-${slot.startTime}-${hours}`,
        session: slot.session,
        startTime: slot.startTime,
        endTime,
        hours,
        blockHours: slot.session === 'morning' ? blockHours : null,
        maxHours: slot.maxHours,
        label: prettyRange(slot.startTime, endTime),
        price: round(rate.ratePerUnit * billableUnits),
        dueNow: dueNowFor(round(rate.ratePerUnit * billableUnits), settings),
        perHourRate,
        blockRate: slot.session === 'morning' ? rate.ratePerUnit : null,
        specialApplied: rate.specialApplied,
        available: !clash && !blockClash && !started,
        reason: blockClash
          ? `Blocked: ${blockClash.reason}`
          : started
            ? 'Already started'
            : clash
              ? clash.status === 'locked'
                ? 'Held by another payment'
                : 'Already booked'
              : null,
        clashStatus: clash?.status ?? null,
        lockExpiresAt: clash?.expiresAt ?? null,
      })
    }
  }

  return { ground, date, slots, dayType: isWeekend(date) ? 'weekend' : 'weekday' }
}
