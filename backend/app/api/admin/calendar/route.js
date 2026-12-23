import { getSettings, listBlocked, listBookings } from '@/lib/repo'
import { GROUND_LABELS } from '@/lib/defaults'
import { buildSlots, prettyRange, toMinutes, todayIST } from '@/lib/time'
import { fail, ok, requireAdmin } from '@/lib/http'

const MONTH_RE = /^\d{4}-\d{2}$/

/** Month grid for both grounds: booked ranges, blocked ranges and free capacity. */
export async function GET(request) {
  const denied = requireAdmin(request)
  if (denied) return denied

  const month = request.nextUrl.searchParams.get('month') ?? todayIST().slice(0, 7)
  if (!MONTH_RE.test(month)) return fail('month must be YYYY-MM', 422)

  const [settings, bookings, blocked] = await Promise.all([
    getSettings(),
    listBookings({ date: { $gte: `${month}-01`, $lte: `${month}-31` } }, { limit: 4000 }),
    listBlocked({ from: `${month}-01`, to: `${month}-31` }),
  ])

  const [year, num] = month.split('-').map(Number)
  const daysInMonth = new Date(Date.UTC(year, num, 0)).getUTCDate()
  const grounds = Object.keys(GROUND_LABELS)
  const slotCapacity = {}
  for (const ground of grounds) {
    slotCapacity[ground] = buildSlots({
      settings,
      date: `${month}-01`,
      groundPricing: { blockHours: settings.morningBlockHours },
    }).filter((s) => s.session === 'morning').length
  }

  const days = []
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${month}-${String(day).padStart(2, '0')}`
    const entry = { date, grounds: {} }
    for (const ground of grounds) {
      const rows = bookings
        .filter((b) => b.date === date && b.ground === ground && ['pending', 'confirmed', 'cancel_requested', 'completed'].includes(b.status))
        .map((b) => ({
          bookingCode: b.bookingCode,
          label: `${prettyRange(b.startTime, b.endTime)} · ${b.customer?.name ?? ''}`,
          startTime: b.startTime,
          endTime: b.endTime,
          hours: b.hours,
          status: b.status,
          paymentStatus: b.paymentStatus,
          amount: b.totalAmount,
          paid: b.amountPaid,
          customer: b.customer,
        }))
        .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))
      const blocks = blocked
        .filter((x) => x.date === date && x.ground === ground)
        .map((x) => ({ startTime: x.startTime, endTime: x.endTime, reason: x.reason, id: x.id }))
      entry.grounds[ground] = {
        booked: rows,
        blocked: blocks,
        hoursBooked: rows.reduce((total, r) => total + r.hours, 0),
        revenue: rows.reduce((total, r) => total + (r.paid ?? 0), 0),
      }
    }
    days.push(entry)
  }

  return ok({
    month,
    today: todayIST(),
    grounds: grounds.map((g) => ({ key: g, label: GROUND_LABELS[g] })),
    morningBlocksPerDay: slotCapacity,
    windows: { morning: settings.morningWindow, night: settings.nightWindow },
    days,
  })
}
