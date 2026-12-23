import { listBookings } from '@/lib/repo'
import { BOOKING_COLUMNS, MONTHLY_COLUMNS, bookingsToRows, buildWorkbook, revenueByMonth } from '@/lib/excel'
import { addDays, todayIST } from '@/lib/time'
import { fail, requireAdmin } from '@/lib/http'

const STATUSES = ['pending', 'confirmed', 'cancelled', 'cancel_requested', 'completed', 'failed']

export async function GET(request) {
  const denied = requireAdmin(request)
  if (denied) return denied

  const params = request.nextUrl.searchParams
  const today = todayIST()
  const from = params.get('from') || addDays(today, -30)
  const to = params.get('to') || addDays(today, 30)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return fail('Invalid date range', 422)

  const filter = { date: { $gte: from, $lte: to } }
  if (params.get('ground')) filter.ground = params.get('ground')
  const status = params.get('status')
  if (status && status !== 'all') {
    if (!STATUSES.includes(status)) return fail('Unknown status', 422)
    filter.status = status
  }
  if (params.get('paymentStatus')) filter.paymentStatus = params.get('paymentStatus')

  const bookings = await listBookings(filter, { limit: 20_000, sort: { date: 1, startTime: 1 } })
  const type = params.get('type') === 'monthly' ? 'monthly' : 'bookings'

  const sheets =
    type === 'monthly'
      ? [{ name: 'Monthly revenue', columns: MONTHLY_COLUMNS, rows: revenueByMonth(bookings) }]
      : [
          { name: 'Bookings', columns: BOOKING_COLUMNS, rows: bookingsToRows(bookings) },
          { name: 'Monthly revenue', columns: MONTHLY_COLUMNS, rows: revenueByMonth(bookings) },
        ]

  const workbook = buildWorkbook({ sheets, title: `BPCG ${type} report ${from} to ${to}` })
  const filename = `BPCG-${type}-${from}_${to}.xlsx`
  return new Response(workbook, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Row-Count': String(bookings.length),
    },
  })
}
