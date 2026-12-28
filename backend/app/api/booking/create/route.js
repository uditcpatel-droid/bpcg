import { startBooking } from '@/lib/booking'
import { checkCaptcha, validateBookingInput } from '@/lib/security'
import { publicRazorpayConfig } from '@/lib/razorpay'
import { fail, limit, ok, readBody, sameOrigin } from '@/lib/http'

export async function POST(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const throttled = limit(request, { limit: 8, windowSeconds: 300, bucket: 'booking_create' })
  if (throttled) return throttled

  const body = await readBody(request)
  const { errors, value } = validateBookingInput(body)
  if (errors.length) return fail(errors[0], 422, { errors })

  const result = await startBooking({
    customer: { name: value.name, phone: value.phone, email: value.email, notes: value.notes },
    slot: {
      ground: value.ground,
      date: value.date,
      session: value.session,
      startTime: value.startTime,
      hours: value.hours,
    },
    captchaValid: checkCaptcha(body.captchaToken, body.captchaAnswer),
    paymentChoice: value.paymentChoice,
  })

  if (!result.ok) return fail(result.error, 409, { code: result.code })

  return ok({
    booking: {
      bookingCode: result.booking.bookingCode,
      status: result.booking.status,
      phone: result.booking.customer.phone,
    },
    quote: {
      ground: result.quote.ground,
      groundLabel: result.quote.groundLabel,
      date: result.quote.date,
      dateLabel: result.quote.dateLabel,
      session: result.quote.session,
      startTime: result.quote.startTime,
      endTime: result.quote.endTime,
      hours: result.quote.hours,
      rateLabel: result.quote.rateLabel,
      ratePerUnit: result.quote.ratePerUnit,
      total: result.quote.total,
      amountDueNow: result.quote.amountDueNow,
      advanceAmount: result.quote.advanceAmount,
      fullAmount: result.quote.fullAmount,
      canChoosePaymentPlan: result.quote.canChoosePaymentPlan,
      balance: result.quote.balance,
      dueLabel: result.quote.dueLabel,
      paymentMode: result.quote.paymentMode,
    },
    order: result.order ? { id: result.order.id, amount: result.order.amount, currency: result.order.currency } : null,
    razorpay: publicRazorpayConfig(),
    paymentMethod: result.paymentMethod,
    razorpayMeUrl: result.razorpayMeUrl || null,
    paymentLinkAutoFilled: Boolean(result.paymentLinkAutoFilled),
    lockMinutes: result.lockMinutes,
    simulated: result.simulated,
  })
}
