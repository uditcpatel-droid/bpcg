import { listBookings } from '@/lib/repo'
import { sendDailyExcelReport } from '@/lib/notify'
import { BOOKING_COLUMNS, MONTHLY_COLUMNS, bookingsToRows, buildWorkbook, revenueByMonth } from '@/lib/excel'
import { addDays, todayIST } from '@/lib/time'
import { cronAuthorized, fail, ok } from '@/lib/http'

const REVENUE_STATUSES = ['confirmed', 'completed', 'cancel_requested']

/** Optional Vercel Cron job: emails yesterday's booking sheet to the owner. */
export async function GET(request) {
  if (!cronAuthorized(request)) return fail('Unauthorized cron call', 401)

  const date = request.nextUrl.searchParams.get('date') || addDays(todayIST(), -1)
  const bookings = await listBookings({ date }, { limit: 5000, sort: { startTime: 1 } })
  const included = bookings.filter((b) => REVENUE_STATUSES.includes(b.status))
  const sum = (rows, key) => rows.reduce((total, b) => total + (b[key] ?? 0), 0)

  const buffer = buildWorkbook({
    title: `BPCG daily summary ${date}`,
    sheets: [
      { name: 'Bookings', columns: BOOKING_COLUMNS, rows: bookingsToRows(bookings) },
      { name: 'Summary', columns: MONTHLY_COLUMNS, rows: revenueByMonth(bookings) },
    ],
  })

  const result = await sendDailyExcelReport({
    buffer,
    filename: `BPCG-daily-${date}.xlsx`,
    dateLabel: date,
    stats: {
      count: included.length,
      collected: sum(included, 'amountPaid'),
      booked: sum(included, 'totalAmount'),
      balance: included.reduce((total, b) => total + Math.max(0, (b.totalAmount ?? 0) - (b.amountPaid ?? 0)), 0),
    },
  })

  return ok({ date, rows: bookings.length, email: result })
}

export const dynamic = 'force-dynamic'
