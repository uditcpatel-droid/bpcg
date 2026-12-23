import { getBookingByCode } from '@/lib/repo'
import { requestCancellation } from '@/lib/booking'
import { clean, normalizePhone, PHONE_RE } from '@/lib/security'
import { bookingView } from '@/lib/view'
import { fail, limit, ok, sameOrigin } from '@/lib/http'

/** Customer asks for a cancellation; the owner approves it in /admin. */
export async function POST(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const throttled = limit(request, { limit: 6, windowSeconds: 300, bucket: 'booking_cancel' })
  if (throttled) return throttled

  const body = await request.json().catch(() => ({}))
  const phone = normalizePhone(body.phone)
  if (!PHONE_RE.test(phone)) return fail('Enter your 10-digit mobile number', 422)

  const booking = await getBookingByCode(String(body.bookingCode ?? ''))
  if (!booking || normalizePhone(booking.customer?.phone) !== phone) {
    return fail('No booking found for this Booking ID and mobile number', 404)
  }

  const result = await requestCancellation(booking, clean(body.reason, 300))
  if (!result.ok) return fail(result.error, 409)
  return ok({ booking: bookingView(result.booking), message: 'Cancellation request sent. The owner will approve it shortly.' })
}
