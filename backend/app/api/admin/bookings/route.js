import { computeQuote } from '@/lib/pricing'
import {
  createBooking,
  deleteBooking,
  findBooking,
  getBookingByCode,
  listBookings,
  occupiedRanges,
  releaseLocksForBooking,
  updateBooking,
} from '@/lib/repo'
import { fromMinutes, overlaps, toMinutes, todayIST } from '@/lib/time'
import { clean, normalizePhone, PHONE_RE, validateBookingInput } from '@/lib/security'
import { bookingAdminView } from '@/lib/view'
import { notifyBookingConfirmed } from '@/lib/notify'
import { fail, limit, ok, readBody, requireAdmin, sameOrigin } from '@/lib/http'

const FILTER_STATUSES = ['pending', 'confirmed', 'cancelled', 'cancel_requested', 'completed', 'failed']

export async function GET(request) {
  const denied = requireAdmin(request)
  if (denied) return denied

  const params = request.nextUrl.searchParams
  const filter = {}
  if (params.get('date')) filter.date = params.get('date')
  if (params.get('from') || params.get('to')) {
    filter.date = {
      ...(params.get('from') ? { $gte: params.get('from') } : {}),
      ...(params.get('to') ? { $lte: params.get('to') } : {}),
    }
  }
  if (params.get('ground')) filter.ground = params.get('ground')
  if (params.get('status')) filter.status = params.get('status')
  if (params.get('paymentStatus')) filter.paymentStatus = params.get('paymentStatus')
  const search = clean(params.get('q') ?? '', 40)
  if (search) {
    const phone = normalizePhone(search)
    filter.$or = PHONE_RE.test(phone)
      ? [{ 'customer.phone': phone }, { bookingCode: search.toUpperCase() }]
      : [{ 'customer.name': { $regex: search, $options: 'i' } }, { bookingCode: search.toUpperCase() }]
  }

  const bookings = await listBookings(filter, { limit: Number(params.get('limit') ?? 500) })
  return ok({
    count: bookings.length,
    bookings: bookings.map(bookingAdminView),
    today: todayIST(),
  })
}

/** Manual / walk-in / phone booking, or an admin-marked cash payment. */
export async function POST(request) {
  const denied = requireAdmin(request)
  if (denied) return denied
  const throttled = limit(request, { limit: 40, windowSeconds: 60, bucket: 'admin_booking' })
  if (throttled) return throttled

  const body = await readBody(request)
  const { errors, value } = validateBookingInput({ ...body, name: body.name ?? 'Walk-in customer' })
  if (errors.length) return fail(errors[0], 422, { errors })

  const quote = await computeQuote({
    ground: value.ground,
    date: value.date,
    session: value.session,
    startTime: value.startTime,
    hours: value.hours,
    allowPast: true,
  })
  if (!quote.ok && body.ignoreConflict !== true) {
    return fail(quote.errors.join(' '), 422, { canOverride: true })
  }
  const endTime = quote.ok ? quote.endTime : fromMinutes(toMinutes(value.startTime) + Number(value.hours) * 60)

  const occupied = await occupiedRanges(value.ground, value.date)
  const clash = [...occupied.bookings, ...occupied.locks].find((other) =>
    overlaps(value.startTime, endTime, other.startTime, other.endTime),
  )
  if (clash && body.ignoreConflict !== true) {
    return fail(
      `This time already has ${clash.bookingCode ?? 'a held slot'}. Save anyway only if you know it is correct.`,
      409,
      { canOverride: true },
    )
  }

  const paymentMode = ['cash', 'offline', 'online', 'free'].includes(body.paymentMode) ? body.paymentMode : 'cash'
  const total =
    body.amountOverride !== undefined && body.amountOverride !== '' && Number.isFinite(Number(body.amountOverride))
      ? Math.max(0, Number(body.amountOverride))
      : paymentMode === 'free'
        ? 0
        : quote.ok
          ? quote.total
          : 0
  const paidAmount =
    paymentMode === 'free'
      ? total
      : body.paidAmount !== undefined && body.paidAmount !== '' && Number.isFinite(Number(body.paidAmount))
        ? Number(body.paidAmount)
        : total
  const status = FILTER_STATUSES.includes(body.status) ? body.status : 'confirmed'

  const booking = await createBooking({
    date: value.date,
    ground: value.ground,
    session: value.session,
    startTime: value.startTime,
    endTime,
    hours: Number(value.hours),
    blockHours: quote.ok ? quote.blockHours : null,
    customer: { name: value.name, phone: value.phone, email: value.email, notes: value.notes },
    pricingSnapshot: quote.ok
      ? {
        ratePerUnit: quote.ratePerUnit,
        rateLabel: quote.rateLabel,
        dayType: quote.dayType,
        units: quote.units,
        specialApplied: quote.specialApplied,
        specialLabel: quote.specialLabel,
        paymentMode: quote.paymentMode,
        computedBy: 'admin',
        computedAt: new Date().toISOString(),
      }
      : { computedBy: 'admin', manualAmount: true, errors: quote.errors },
    totalAmount: total,
    amountDueNow: total,
    amountPaid: Math.max(0, Math.min(paidAmount, total)),
    paymentMode,
    paymentStatus:
      paidAmount >= total && total > 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid',
    status,
    source: body.source === 'phone' ? 'phone' : 'walk_in',
    remarks: clean(body.remarks, 300),
  })

  if (body.notify !== false) await notifyBookingConfirmed(booking, { stage: 'manual' })
  return ok({ booking: bookingAdminView(booking) })
}

/** Status / payment edits from the bookings table and the calendar. */
export async function PATCH(request) {
  const denied = requireAdmin(request)
  if (denied) return denied

  const body = await readBody(request)
  const booking = body.id
    ? await findBooking({ id: body.id })
    : await getBookingByCode(String(body.bookingCode ?? ''))
  if (!booking) return fail('Booking not found', 404)

  const patch = {}
  if (body.status && FILTER_STATUSES.includes(body.status)) patch.status = body.status
  if (body.remarks !== undefined) patch.remarks = clean(body.remarks, 300)
  if (body.cancelReason !== undefined) patch.cancelReason = clean(body.cancelReason, 300)
  if (body.paymentStatus && ['pending', 'paid', 'partial', 'failed', 'refunded', 'unpaid'].includes(body.paymentStatus)) {
    patch.paymentStatus = body.paymentStatus
  }
  if (body.amountPaid !== undefined) {
    patch.amountPaid = Math.max(0, Math.min(Number(body.amountPaid) || 0, booking.totalAmount))
    if (patch.amountPaid >= booking.totalAmount) patch.paymentStatus = 'paid'
  }
  if (body.totalAmount !== undefined && Number.isFinite(Number(body.totalAmount))) {
    patch.totalAmount = Math.max(0, Number(body.totalAmount))
  }
  if (body.customer) {
    patch.customer = {
      name: clean(body.customer.name ?? booking.customer?.name, 80),
      phone: normalizePhone(body.customer.phone ?? booking.customer?.phone),
      email: clean(body.customer.email ?? booking.customer?.email, 120),
      notes: clean(body.customer.notes ?? booking.customer?.notes, 400),
    }
  }
  // Marking a booking cancelled or confirmed frees the temporary payment slot lock.
  if (patch.status === 'cancelled' || patch.status === 'confirmed') {
    if (patch.status === 'confirmed') patch.expiresAt = null
    await releaseLocksForBooking(booking)
  }

  const updated = await updateBooking(booking.id, patch)
  if (body.notify === true && updated.status === 'confirmed') await notifyBookingConfirmed(updated)
  return ok({ booking: bookingAdminView(updated) })
}

/** Permanently delete a booking (for test/duplicate/mistake entries) and free any slot lock. */
export async function DELETE(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const denied = requireAdmin(request)
  if (denied) return denied

  const id = request.nextUrl.searchParams.get('id')
  const code = request.nextUrl.searchParams.get('bookingCode')
  let body = {}
  if (!id && !code) {
    try {
      body = await readBody(request)
    } catch {
      body = {}
    }
  }
  const targetId = id || body.id
  const targetCode = code || body.bookingCode
  if (!targetId && !targetCode) return fail('Booking id or bookingCode required', 422)

  const booking = targetId
    ? await findBooking({ id: String(targetId) })
    : await getBookingByCode(String(targetCode))
  if (!booking) return fail('Booking not found', 404)

  await releaseLocksForBooking(booking)
  const removed = await deleteBooking(booking.id)
  return ok({ deleted: removed.deletedCount > 0, id: booking.id, bookingCode: booking.bookingCode })
}
