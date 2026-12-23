import { getBookingByCode, updateBooking } from '@/lib/repo'
import { confirmPaidBooking, markFailed } from '@/lib/booking'
import { verifyWebhookSignature } from '@/lib/razorpay'
import { fail, ok } from '@/lib/http'

/**
 * Razorpay webhook. The webhook is the authority on payments; the browser callback
 * is only a convenience path. The raw body signature is verified server-side.
 */
export async function POST(request) {
  const raw = await request.text()
  const signature = request.headers.get('x-razorpay-signature') ?? ''
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
    return fail('RAZORPAY_WEBHOOK_SECRET is not set on the server', 500)
  }
  if (!verifyWebhookSignature(raw, signature)) return fail('Invalid webhook signature', 401)

  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    return fail('Malformed webhook body', 400)
  }

  const event = payload?.event
  const entity = payload?.payload?.payment?.entity ?? payload?.payload?.order?.entity ?? {}
  const bookingCode = entity.notes?.bookingCode ?? entity.receipt
  if (!bookingCode) return ok({ ignored: true, reason: 'no booking code on this payment' })

  const booking = await getBookingByCode(bookingCode)
  if (!booking) return ok({ ignored: true, reason: 'unknown booking' })

  if (event === 'payment.captured') {
    if (booking.paymentStatus === 'paid') return ok({ ignored: true, reason: 'already paid' })
    const result = await confirmPaidBooking(booking, {
      paymentId: entity.id ?? null,
      orderId: entity.order_id ?? booking.razorpay?.orderId ?? null,
      source: 'webhook',
    })
    if (!result.ok) return fail(result.error, 409)
    return ok({ bookingCode, status: result.booking.status })
  }

  if (event === 'payment.failed' || event === 'order.failed') {
    const reason = entity.error_description ?? entity.status ?? 'Payment failed'
    await markFailed(booking, reason)
    return ok({ bookingCode, status: 'failed' })
  }

  if (event === 'refund.processed') {
    await updateBooking(booking.id, { paymentStatus: 'refunded', status: 'cancelled' })
    return ok({ bookingCode, status: 'refunded' })
  }

  return ok({ ignored: true, reason: `unhandled event: ${event ?? 'unknown'}` })
}
