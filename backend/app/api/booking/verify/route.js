import { confirmPaidBooking, markFailed, resolvePaymentMethod, submitRazorpayMePayment } from '@/lib/booking'
import { getBookingByCode, getSettings } from '@/lib/repo'
import { razorpayIsConfigured } from '@/lib/razorpay'
import { normalizePhone } from '@/lib/security'
import { bookingView } from '@/lib/view'
import { fail, limit, ok, readBody, sameOrigin } from '@/lib/http'

async function findOwnedBooking(request) {
  const body = await readBody(request)
  const booking = await getBookingByCode(String(body.bookingCode ?? ''))
  if (!booking) return { error: fail('Booking not found', 404) }
  // Only the holder of the booking phone number may confirm or fail a booking.
  if (normalizePhone(body.phone) !== normalizePhone(booking.customer?.phone)) {
    return { error: fail('Phone number does not match this booking', 403) }
  }
  return { booking, body }
}

export async function POST(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const throttled = limit(request, { limit: 12, windowSeconds: 120, bucket: 'booking_verify' })
  if (throttled) return throttled

  const found = await findOwnedBooking(request)
  if (found.error) return found.error
  const { booking, body } = found

  if (razorpayIsConfigured()) {
    const paymentId = String(body.razorpay_payment_id ?? '')
    const orderId = String(body.razorpay_order_id ?? booking.razorpay?.orderId ?? '')
    const signature = String(body.razorpay_signature ?? '')
    if (!paymentId || !orderId || !signature) return fail('Missing Razorpay payment details', 422)
    const result = await confirmPaidBooking(booking, { paymentId, orderId, signature, source: 'checkout' })
    if (!result.ok) return fail(result.error, 409)
    return ok({ booking: bookingView(result.booking), verified: 'signature' })
  }

  const settings = await getSettings()
  const paymentFlow = resolvePaymentMethod(settings, {
    paymentMode: booking.amountDueNow < booking.totalAmount ? 'advance' : 'full',
  })

  if (paymentFlow.method === 'razorpay_me') {
    const paymentReference = String(body.paymentReference ?? body.razorpay_payment_id ?? '').trim()
    if (!paymentReference) {
      return fail('Enter your Razorpay Payment ID or UPI reference number after paying.', 422)
    }
    const result = await submitRazorpayMePayment(booking, { paymentReference })
    if (!result.ok) return fail(result.error, result.error.includes('valid') ? 422 : 409)
    return ok({
      booking: bookingView(result.booking),
      paymentMethod: 'razorpay_me',
      pendingVerification: result.booking.status === 'pending',
    })
  }

  if (paymentFlow.method === 'offline') {
    const result = await confirmPaidBooking(booking, { source: 'offline' })
    if (!result.ok) return fail(result.error, 409)
    return ok({ booking: bookingView(result.booking), paymentMethod: 'offline' })
  }

  // No Razorpay keys or Razorpay.me link configured: the payment step is simulated so the flow stays testable.
  const result = await confirmPaidBooking(booking, {
    paymentId: `SIMULATED_${Date.now()}`,
    source: 'simulated',
  })
  if (!result.ok) return fail(result.error, 409)
  return ok({ booking: bookingView(result.booking), simulated: true })
}

/** Called when the customer closes the Razorpay checkout without paying. */
export async function PATCH(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const throttled = limit(request, { limit: 20, windowSeconds: 120, bucket: 'booking_verify' })
  if (throttled) return throttled

  const found = await findOwnedBooking(request)
  if (found.error) return found.error
  const { booking, body } = found
  if (booking.status === 'confirmed') return ok({ booking: bookingView(booking), idempotent: true })
  const updated = await markFailed(booking, body.reason || 'Payment cancelled by customer')
  return ok({ booking: bookingView(updated) })
}
