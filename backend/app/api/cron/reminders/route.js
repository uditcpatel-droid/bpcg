import { getSettings, listBookings, updateBooking } from '@/lib/repo'
import { sweepStalePending } from '@/lib/booking'
import { sendReminder } from '@/lib/notify'
import { istParts, istToUtc } from '@/lib/time'
import { cronAuthorized, fail, ok } from '@/lib/http'

/**
 * Vercel Cron target (see vercel.json). Frees timed-out payments and sends the
 * "3 hours before your slot" reminder once per booking.
 */
export async function GET(request) {
  if (!cronAuthorized(request)) return fail('Unauthorized cron call', 401)

  const released = await sweepStalePending()
  const settings = await getSettings()
  const hoursBefore = Number(settings.reminderHoursBefore ?? 3)

  const today = istParts().date
  const candidates = await listBookings(
    { status: 'confirmed', reminderSent: false, date: { $gte: today } },
    { limit: 400 },
  )

  let sent = 0
  for (const booking of candidates) {
    const start = istToUtc(booking.date, booking.startTime)
    const msUntil = start.getTime() - Date.now()
    if (msUntil <= 0 || msUntil > hoursBefore * 3600_000) continue
    await sendReminder(booking)
    await updateBooking(booking.id, { reminderSent: true })
    sent += 1
  }

  return ok({ releasedPending: released, remindersSent: sent, hoursBefore })
}

export const dynamic = 'force-dynamic'
