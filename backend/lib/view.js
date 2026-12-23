import { GROUND_LABELS } from './defaults.js'
import { prettyDate, prettyRange } from './time.js'

/** Public-safe booking shape (no internal ids, no payment secrets). */
export function bookingView(booking, { includeCustomer = false } = {}) {
  if (!booking) return null
  return {
    bookingCode: booking.bookingCode,
    date: booking.date,
    dateLabel: prettyDate(booking.date),
    ground: booking.ground,
    groundLabel: GROUND_LABELS[booking.ground] ?? booking.ground,
    session: booking.session,
    startTime: booking.startTime,
    endTime: booking.endTime,
    slotLabel: prettyRange(booking.startTime, booking.endTime),
    hours: booking.hours,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    paymentMode: booking.paymentMode,
    totalAmount: booking.totalAmount,
    amountDueNow: booking.amountDueNow,
    amountPaid: booking.amountPaid ?? 0,
    balance: (booking.totalAmount ?? 0) - (booking.amountPaid ?? 0),
    rate: booking.pricingSnapshot?.ratePerUnit ?? null,
    rateLabel: booking.pricingSnapshot?.rateLabel ?? null,
    dayType: booking.pricingSnapshot?.dayType ?? null,
    paymentId: booking.razorpay?.paymentId ?? null,
    source: booking.source,
    cancelReason: booking.cancelReason ?? '',
    remarks: booking.remarks ?? '',
    createdAt: booking.createdAt ?? null,
    customer: includeCustomer ? booking.customer : undefined,
  }
}

export function bookingAdminView(booking) {
  return {
    ...bookingView(booking, { includeCustomer: true }),
    id: booking.id,
    orderId: booking.razorpay?.orderId ?? null,
    slotToken: booking.slotToken ?? null,
    expiresAt: booking.expiresAt ?? null,
    pricingSnapshot: booking.pricingSnapshot ?? null,
    updatedAt: booking.updatedAt ?? null,
  }
}
