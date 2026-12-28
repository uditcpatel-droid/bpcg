import { computeQuote } from '@/lib/pricing'
import { fail, limit, ok, readBody } from '@/lib/http'

/** Price preview. The price is always calculated here on the server. */
export async function POST(request) {
  const throttled = limit(request, { limit: 90, windowSeconds: 60, bucket: 'quote' })
  if (throttled) return throttled

  const body = await readBody(request)
  const quote = await computeQuote({
    ground: body.ground,
    date: body.date,
    session: body.session,
    startTime: body.startTime,
    hours: body.hours,
    paymentChoice:
      body.paymentChoice === 'full' ? 'full' : body.paymentChoice === 'advance' ? 'advance' : undefined,
  })
  if (!quote.ok) return fail(quote.errors.join(' '), 422, { errors: quote.errors })
  return ok({ quote })
}
