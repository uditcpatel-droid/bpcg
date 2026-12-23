import { getAvailability } from '@/lib/pricing'
import { DATE_RE } from '@/lib/security'
import { fail, ok, limit } from '@/lib/http'
import { todayIST, addDays } from '@/lib/time'

export async function GET(request) {
  const throttled = limit(request, { limit: 120, windowSeconds: 60, bucket: 'availability' })
  if (throttled) return throttled

  const params = request.nextUrl.searchParams
  const ground = params.get('ground')
  const date = params.get('date')
  const slotToken = params.get('token')

  if (!['big', 'small'].includes(ground)) return fail('Invalid ground')
  if (!DATE_RE.test(date ?? '')) return fail('Invalid date')
  if (date < todayIST() || date > addDays(todayIST(), 365)) return fail('Date out of range')

  const availability = await getAvailability({ ground, date, slotToken: slotToken || undefined })
  return ok(availability)
}
