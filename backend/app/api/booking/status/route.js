import { getBookingByCode, getBookingsForPhone } from '@/lib/repo'
import { normalizePhone, PHONE_RE } from '@/lib/security'
import { bookingView } from '@/lib/view'
import { fail, limit, ok } from '@/lib/http'
import { sweepStalePending } from '@/lib/booking'

/** No login: a customer proves ownership with phone number + Booking ID. */
export async function POST(request) {
  const throttled = limit(request, { limit: 20, windowSeconds: 60, bucket: 'booking_status' })
  if (throttled) return throttled

  const body = await request.json().catch(() => ({}))
  const phone = normalizePhone(body.phone)
  if (!PHONE_RE.test(phone)) return fail('Enter your 10-digit mobile number', 422)

  await sweepStalePending().catch(() => {})

  const code = String(body.bookingCode ?? '').trim().toUpperCase()
  if (code) {
    const booking = await getBookingByCode(code)
    if (!booking || normalizePhone(booking.customer?.phone) !== phone) {
      return fail('No booking found for this Booking ID and mobile number', 404)
    }
    return ok({ booking: bookingView(booking), bookings: [bookingView(booking)] })
  }

  const bookings = await getBookingsForPhone(phone)
  return ok({ bookings: bookings.map((b) => bookingView(b)) })
}
