import { GROUND_LABELS } from './defaults.js'
import { prettyDate, prettyRange, rupees } from './time.js'

const STATUS_TEXT = {
  pending: 'Awaiting payment',
  confirmed: 'Confirmed',
  cancel_requested: 'Cancellation requested',
  cancelled: 'Cancelled',
  completed: 'Completed',
  failed: 'Payment failed',
}

/** Shapes a booking into the receipt layout used by the PDF and the on-screen receipt. */
export function buildReceipt(booking, settings) {
  const snapshot = booking.pricingSnapshot ?? {}
  const balance = (booking.totalAmount ?? 0) - (booking.amountPaid ?? 0)
  const rows = [
    { label: 'Customer', value: `${booking.customer?.name ?? ''}` },
    { label: 'Mobile', value: booking.customer?.phone ?? '' },
    { label: 'Date', value: prettyDate(booking.date) },
    { label: 'Ground', value: GROUND_LABELS[booking.ground] ?? booking.ground },
    { label: 'Session', value: `${booking.session === 'night' ? 'Night (floodlights)' : 'Morning'}` },
    { label: 'Time', value: `${prettyRange(booking.startTime, booking.endTime)} (IST)` },
    { label: 'Duration', value: `${booking.hours} hour${booking.hours === 1 ? '' : 's'}` },
    { label: 'Rate applied', value: `${rupees(snapshot.ratePerUnit ?? 0)} · ${snapshot.rateLabel ?? ''}` },
  ]
  if (booking.customer?.email) rows.push({ label: 'Email', value: booking.customer.email })
  if (booking.customer?.notes) rows.push({ label: 'Notes', value: booking.customer.notes })

  const totals = [
    { label: `Total booking amount (${booking.hours} hr${booking.hours === 1 ? '' : 's'})`, value: String(booking.totalAmount) },
    { label: snapshot.paymentMode === 'advance' ? 'Advance paid now' : 'Paid now', value: String(booking.amountPaid ?? 0) },
  ]
  if (balance > 0) {
    totals.push({ label: 'Balance payable at ground', value: String(balance) })
  }
  totals.push({ label: 'Payment status', value: (booking.paymentStatus ?? '').toUpperCase() })

  return {
    businessName: settings?.businessName ?? 'BPCG Cricket Ground',
    subtitle: `${settings?.shortName ?? 'BPCG'} · ${settings?.phones?.length ? 'Call ' + settings.phones.join(' / ') : ''}`,
    bookingCode: booking.bookingCode,
    status: STATUS_TEXT[booking.status] ?? booking.status,
    issueAt: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
    rows,
    totals,
    footerLines: [
      booking.razorpay?.paymentId ? `Payment reference: ${booking.razorpay.paymentId}` : '',
      settings?.cancellationPolicy ? `Cancellation: ${settings.cancellationPolicy}` : '',
    ].filter(Boolean),
    thanks: 'Thank you for booking with us. Please reach the ground 15 minutes before your slot.',
  }
}
