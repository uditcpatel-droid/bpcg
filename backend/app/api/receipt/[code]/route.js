import { getBookingByCode, getSettings } from '@/lib/repo'
import { buildReceiptPdf } from '@/lib/pdf'
import { buildReceipt } from '@/lib/receipt'
import { normalizePhone, readAdminSession } from '@/lib/security'
import { fail } from '@/lib/http'

/** A receipt is only readable by the booking owner (phone match) or a logged-in admin. */
function allowed(request, booking) {
  if (readAdminSession(request.headers.get('cookie') ?? '')) return true
  const phone = request.nextUrl.searchParams.get('phone')
  return normalizePhone(phone) === normalizePhone(booking.customer?.phone)
}

export async function GET(request, context) {
  const { code } = await context.params
  const booking = await getBookingByCode(String(code))
  if (!booking) return fail('Booking not found', 404)
  if (!allowed(request, booking)) return fail('Please enter the mobile number used for this booking', 403)

  const settings = await getSettings()
  const pdf = buildReceiptPdf(buildReceipt(booking, settings))
  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="BPCG-receipt-${booking.bookingCode}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
