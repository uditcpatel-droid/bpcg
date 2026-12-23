import { getBookingByCode, getSettings } from '@/lib/repo'
import { buildBookingIcs } from '@/lib/ics'
import { GROUND_LABELS } from '@/lib/defaults'
import { normalizePhone, readAdminSession } from '@/lib/security'
import { fail } from '@/lib/http'

export async function GET(request, context) {
  const { code } = await context.params
  const booking = await getBookingByCode(String(code))
  if (!booking) return fail('Booking not found', 404)

  const isAdmin = Boolean(readAdminSession(request.headers.get('cookie') ?? ''))
  const phone = request.nextUrl.searchParams.get('phone')
  if (!isAdmin && normalizePhone(phone) !== normalizePhone(booking.customer?.phone)) {
    return fail('Please enter the mobile number used for this booking', 403)
  }

  const settings = await getSettings()
  const ics = buildBookingIcs({
    booking: { ...booking, groundLabel: GROUND_LABELS[booking.ground] },
    businessName: settings.businessName,
  })
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="BPCG-${booking.bookingCode}.ics"`,
      'Cache-Control': 'no-store',
    },
  })
}
