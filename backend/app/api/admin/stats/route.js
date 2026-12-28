import { listBookings } from '@/lib/repo'
import { addDays, istParts, prettyRange, rupees, todayIST } from '@/lib/time'
import { GROUND_LABELS } from '@/lib/defaults'
import { ok, requireAdmin } from '@/lib/http'

const REVENUE_STATUSES = ['confirmed', 'completed', 'cancel_requested']

export async function GET(request) {
  const denied = requireAdmin(request)
  if (denied) return denied

  const today = todayIST()
  const weekAgo = addDays(today, -6)
  const monthStart = today.slice(0, 8) + '01'
  const windowStart = addDays(today, -13)

  const bookings = await listBookings({ date: { $gte: windowStart } }, { limit: 3000 })
  const all = await listBookings({}, { limit: 5000 })

  const sum = (rows, key = 'amountPaid') => rows.reduce((total, b) => total + (b[key] ?? 0), 0)
  const counted = (rows) => rows.filter((b) => REVENUE_STATUSES.includes(b.status))
  const revenue = (rows) => {
    const included = counted(rows)
    return {
      collected: sum(included),
      booked: sum(included, 'totalAmount'),
      balance: included.reduce((total, b) => total + Math.max(0, (b.totalAmount ?? 0) - (b.amountPaid ?? 0)), 0),
    }
  }

  const todayRows = bookings.filter((b) => b.date === today)
  const weekRows = bookings.filter((b) => b.date >= weekAgo && b.date <= today)
  const monthRows = bookings.filter((b) => b.date >= monthStart && b.date <= today)

  const series = []
  for (let i = 13; i >= 0; i -= 1) {
    const date = addDays(today, -i)
    const rows = bookings.filter((b) => b.date === date && REVENUE_STATUSES.includes(b.status))
    series.push({ date, collected: sum(rows), booked: sum(rows, 'totalAmount'), count: rows.length })
  }

  const upcoming = all
    .filter((b) => b.date >= today && ['confirmed', 'pending', 'cancel_requested'].includes(b.status))
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
    .slice(0, 12)
    .map((b) => ({
      bookingCode: b.bookingCode,
      date: b.date,
      slot: prettyRange(b.startTime, b.endTime),
      ground: GROUND_LABELS[b.ground] ?? b.ground,
      customer: b.customer?.name,
      phone: b.customer?.phone,
      status: b.status,
      amount: b.totalAmount,
      paid: b.amountPaid,
    }))

  const statusCounts = {}
  for (const b of all) statusCounts[b.status] = (statusCounts[b.status] ?? 0) + 1

  const groundSplit = {}
  for (const ground of Object.keys(GROUND_LABELS)) {
    const rows = monthRows.filter((b) => b.ground === ground && REVENUE_STATUSES.includes(b.status))
    groundSplit[ground] = { label: GROUND_LABELS[ground], count: rows.length, collected: sum(rows) }
  }

  return ok({
    today,
    clockIst: istParts().time,
    totals: {
      today: { count: todayRows.length, ...revenue(todayRows) },
      week: { count: weekRows.length, ...revenue(weekRows) },
      month: { count: monthRows.length, ...revenue(monthRows) },
    },
    formatted: {
      today: rupees(revenue(todayRows).collected),
      week: rupees(revenue(weekRows).collected),
      month: rupees(revenue(monthRows).collected),
    },
    pendingPayments: all.filter((b) => b.status === 'pending').length,
    cancelRequests: all.filter((b) => b.status === 'cancel_requested').length,
    unpaidBalance: all
      .filter((b) => REVENUE_STATUSES.includes(b.status))
      .reduce((total, b) => total + Math.max(0, (b.totalAmount ?? 0) - (b.amountPaid ?? 0)), 0),
    series,
    groundSplit,
    statusCounts,
    upcoming,
    todayBookings: todayRows.map((b) => ({
      bookingCode: b.bookingCode,
      slot: prettyRange(b.startTime, b.endTime),
      ground: GROUND_LABELS[b.ground] ?? b.ground,
      customer: b.customer?.name,
      phone: b.customer?.phone,
      status: b.status,
      paymentStatus: b.paymentStatus,
      amount: b.totalAmount,
      paid: b.amountPaid,
    })),
    bookingCount: all.length,
  })
}
