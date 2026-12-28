import crypto from 'node:crypto'
import { computeQuote } from './pricing.js'
import { overlaps } from './time.js'
import {
  createBooking,
  getBookingByCode,
  getSettings,
  listBookings,
  lockSlot,
  occupiedRanges,
  releaseSlotLock,
  updateBooking,
} from './repo.js'
import { getStore } from './store.js'
import {
  notifyBookingConfirmed,
  notifyCancellationRequest,
  notifyPaymentFailure,
} from './notify.js'
import {
  buildRazorpayPaymentUrl,
  createOrder,
  isStaticRazorpayMeUrl,
  isValidPaymentReference,
  normalizeRazorpayMeUrl,
  razorpayIsConfigured,
  verifyPaymentSignature,
} from './razorpay.js'

/** Determines which online/offline payment flow applies for current settings and env keys. */
export function resolvePaymentMethod(settings, quote) {
  if (!settings?.payment?.onlineEnabled) return { method: 'offline', razorpayMeUrl: '', dedicatedAdvanceLink: false }
  if (razorpayIsConfigured()) return { method: 'razorpay_checkout', razorpayMeUrl: '', dedicatedAdvanceLink: false }
  const advanceUrl = normalizeRazorpayMeUrl(settings.payment?.advancePaymentUrl)
  if (quote?.paymentMode === 'advance' && advanceUrl) {
    return { method: 'razorpay_me', razorpayMeUrl: advanceUrl, dedicatedAdvanceLink: true }
  }
  const razorpayMeUrl = normalizeRazorpayMeUrl(settings.payment?.razorpayMeUrl)
  if (razorpayMeUrl) return { method: 'razorpay_me', razorpayMeUrl, dedicatedAdvanceLink: false }
  return { method: 'simulated', razorpayMeUrl: '', dedicatedAdvanceLink: false }
}

/**
 * Step 1 of paying: hold the slot for 10 minutes and create a `pending` booking.
 * The lock has a TTL so an abandoned payment frees the ground automatically.
 */
export async function startBooking({ customer, slot, captchaValid, paymentChoice }) {
  if (captchaValid !== true) return { ok: false, error: 'Please answer the spam-check question.' }

  const settings = await getSettings()
  const quote = await computeQuote({
    ground: slot.ground,
    date: slot.date,
    session: slot.session,
    startTime: slot.startTime,
    hours: slot.hours,
    paymentChoice,
  })
  if (!quote.ok) return { ok: false, error: quote.errors.join(' ') }
  if (quote.amountDueNow <= 0 && settings.payment?.onlineEnabled) {
    return { ok: false, error: 'Online payment amount is 0. Please contact the ground office.' }
  }

  const minutes = Number(settings.slotLockMinutes || 10)
  const slotToken = crypto.randomUUID()
  const lock = await lockSlot({
    ground: quote.ground,
    date: quote.date,
    startTime: quote.startTime,
    endTime: quote.endTime,
    slotToken,
    minutes,
  })
  if (!lock.ok) {
    return { ok: false, error: 'This slot was just booked by someone else. Please pick another slot.', code: 'SLOT_TAKEN' }
  }

  const paymentFlow = resolvePaymentMethod(settings, quote)
  const booking = await createBooking({
    date: quote.date,
    ground: quote.ground,
    session: quote.session,
    startTime: quote.startTime,
    endTime: quote.endTime,
    hours: quote.hours,
    blockHours: quote.blockHours,
    customer,
    pricingSnapshot: {
      ratePerUnit: quote.ratePerUnit,
      rateLabel: quote.rateLabel,
      dayType: quote.dayType,
      units: quote.units,
      specialApplied: quote.specialApplied,
      specialLabel: quote.specialLabel,
      paymentMode: quote.paymentMode,
      computedAt: new Date().toISOString(),
    },
    totalAmount: quote.total,
    amountDueNow: quote.amountDueNow,
    amountPaid: 0,
    paymentMode: paymentFlow.method === 'offline' ? 'cash' : paymentFlow.method === 'razorpay_me' ? 'razorpay_me' : 'online',
    paymentStatus: 'pending',
    status: 'pending',
    source: 'online',
    slotToken,
    expiresAt: new Date(Date.now() + minutes * 60_000),
  })

  let order = null
  if (paymentFlow.method === 'razorpay_checkout') {
    order = await createOrder({
      amount: quote.amountDueNow,
      receipt: booking.bookingCode,
      notes: {
        bookingCode: booking.bookingCode,
        customer: customer.phone,
        ground: quote.ground,
        date: quote.date,
      },
    })
    await updateBooking(booking.id, { 'razorpay.orderId': order.id })
  }

  const checkoutLink =
    paymentFlow.method === 'razorpay_me'
      ? buildRazorpayPaymentUrl(paymentFlow.razorpayMeUrl, {
          amount: quote.amountDueNow,
          customer,
        })
      : ''
  const paymentLinkAutoFilled = Boolean(
    paymentFlow.dedicatedAdvanceLink || (checkoutLink && !isStaticRazorpayMeUrl(checkoutLink)),
  )

  return {
    ok: true,
    booking: await getBookingByCode(booking.bookingCode),
    quote,
    order,
    lockMinutes: minutes,
    paymentMethod: paymentFlow.method,
    razorpayMeUrl: checkoutLink,
    paymentLinkAutoFilled,
    simulated: paymentFlow.method === 'simulated',
  }
}

/**
 * Re-checks the ground is still free for the whole requested range right before a
 * booking is marked paid, so two overlapping ranges can never both be confirmed.
 */
export async function assertRangeStillFree(booking) {
  const occupied = await occupiedRanges(booking.ground, booking.date)
  const clash = occupied.bookings.find(
    (other) =>
      other.bookingCode !== booking.bookingCode &&
      ['pending', 'confirmed'].includes(other.status) &&
      overlaps(booking.startTime, booking.endTime, other.startTime, other.endTime),
  )
  if (clash) {
    return {
      ok: false,
      error: `This slot was just booked by ${clash.bookingCode}. Payment cannot be confirmed, the slot is released.`,
    }
  }
  return { ok: true }
}

/** Confirms a booking after the payment is proven (client callback, webhook or admin action). */
export async function confirmPaidBooking(booking, { paymentId, orderId, signature, source = 'checkout' }) {
  if (!booking) return { ok: false, error: 'Booking not found' }
  if (booking.status === 'confirmed' || booking.paymentStatus === 'paid') {
    return { ok: true, booking, idempotent: true }
  }

  const fromWebhook = source === 'webhook'
  if (razorpayIsConfigured() && !fromWebhook) {
    // Webhook calls are authenticated by the raw-body signature in the webhook route.
    if (!orderId && !paymentId && !signature) {
      return { ok: false, error: 'Razorpay payment details are missing' }
    }
    const valid = verifyPaymentSignature({
      orderId: orderId ?? booking.razorpay?.orderId,
      paymentId,
      signature,
    })
    if (!valid) {
      await markFailed(booking, 'Invalid payment signature')
      return { ok: false, error: 'Payment signature verification failed' }
    }
  }

  const conflict = await assertRangeStillFree(booking)
  if (!conflict.ok) {
    await markFailed(booking, conflict.error)
    return { ok: false, error: conflict.error }
  }

  const isOffline = source === 'offline'
  const updated = await updateBooking(booking.id, {
    status: 'confirmed',
    paymentStatus: isOffline ? 'unpaid' : booking.amountDueNow < booking.totalAmount ? 'partial' : 'paid',
    amountPaid: isOffline ? 0 : booking.amountDueNow,
    'razorpay.paymentId': isOffline ? null : (paymentId ?? `SIMULATED_${Date.now()}`),
    'razorpay.orderId': orderId ?? booking.razorpay?.orderId ?? null,
    'razorpay.signatureId': signature ?? null,
    expiresAt: null,
  })
  await releaseSlotLock({ slotToken: booking.slotToken })
  await notifyBookingConfirmed(updated, { stage: source === 'webhook' ? 'webhook' : 'confirmed' })
  return { ok: true, booking: updated }
}

/**
 * Records a customer's Razorpay.me payment reference so the slot stays reserved
 * without auto-expiring while the ground owner verifies the transfer in Razorpay.
 */
export async function submitRazorpayMePayment(booking, { paymentReference }) {
  if (!booking) return { ok: false, error: 'Booking not found' }
  if (booking.status === 'confirmed' || booking.paymentStatus === 'paid') {
    return { ok: true, booking, idempotent: true }
  }
  if (['cancelled', 'failed'].includes(booking.status)) {
    return { ok: false, error: 'This booking hold has expired or was cancelled. Please select your slot again.' }
  }
  const ref = String(paymentReference ?? '').trim()
  if (!isValidPaymentReference(ref)) {
    return { ok: false, error: 'Enter a valid Razorpay Payment ID or UPI reference (6–64 characters).' }
  }

  const conflict = await assertRangeStillFree(booking)
  if (!conflict.ok) {
    await markFailed(booking, conflict.error)
    return { ok: false, error: conflict.error }
  }

  const updated = await updateBooking(booking.id, {
    status: 'pending',
    paymentStatus: 'pending',
    paymentMode: 'razorpay_me',
    'razorpay.paymentId': ref,
    expiresAt: null,
  })
  await releaseSlotLock({ slotToken: booking.slotToken })
  await notifyBookingConfirmed(updated, { stage: 'pending_verification' })
  return { ok: true, booking: updated }
}

export async function markFailed(booking, reason) {
  const updated = await updateBooking(booking.id, { status: 'failed', paymentStatus: 'failed' })
  await releaseSlotLock({ slotToken: booking.slotToken })
  await notifyPaymentFailure(updated, reason)
  return updated
}

export async function expirePendingBooking(booking, reason = 'Payment window expired') {
  const updated = await updateBooking(booking.id, { status: 'cancelled', paymentStatus: 'failed' })
  await releaseSlotLock({ slotToken: booking.slotToken })
  if (razorpayIsConfigured() && booking.razorpay?.orderId) await notifyPaymentFailure(updated, reason)
  return updated
}

export async function requestCancellation(booking, reason) {
  if (!booking) return { ok: false, error: 'Booking not found' }
  if (['cancelled', 'cancel_requested'].includes(booking.status)) {
    return { ok: false, error: 'This booking is already cancelled or a cancellation request is pending.' }
  }
  if (!['confirmed', 'pending'].includes(booking.status)) {
    return { ok: false, error: 'This booking cannot be cancelled online. Please call the ground office.' }
  }
  const updated = await updateBooking(booking.id, {
    status: 'cancel_requested',
    cancelReason: reason ?? '',
  })
  await notifyCancellationRequest(updated, reason)
  return { ok: true, booking: updated }
}

/** Housekeeping used by the cron route: release locks/payments that timed out. */
export async function sweepStalePending() {
  const store = await getStore()
  await store.purgeExpired()
  const stale = await listBookings({ status: 'pending', expiresAt: { $lt: new Date() } })
  const expired = stale.filter((b) => b.expiresAt && new Date(b.expiresAt) < new Date())
  for (const booking of expired) await expirePendingBooking(booking)
  return expired.length
}
