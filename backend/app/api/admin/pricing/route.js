import { getPricing, listSpecialRates, savePricing, upsertSpecialRate, deleteSpecialRate } from '@/lib/repo'
import { GROUNDS } from '@/lib/defaults'
import { DATE_RE, clean } from '@/lib/security'
import { fail, ok, readBody, requireAdmin } from '@/lib/http'

export async function GET(request) {
  const denied = requireAdmin(request)
  if (denied) return denied
  const [pricing, specials] = await Promise.all([getPricing(), listSpecialRates()])
  return ok({ pricing, specials, grounds: GROUNDS })
}

/** Rates take effect immediately: every later quote and availability call reads these rows. */
export async function POST(request) {
  const denied = requireAdmin(request)
  if (denied) return denied
  const body = await readBody(request)

  if (Array.isArray(body.removeSpecial)) {
    for (const id of body.removeSpecial) await deleteSpecialRate(String(id))
  }
  if (Array.isArray(body.specials)) {
    for (const entry of body.specials) {
      if (!DATE_RE.test(entry.date ?? '')) continue
      await upsertSpecialRate({
        date: entry.date,
        ground: ['big', 'small', 'both'].includes(entry.ground) ? entry.ground : 'both',
        label: clean(entry.label, 60) || 'Special date',
        morning: entry.morning,
        nightPerHour: entry.nightPerHour,
      })
    }
  }

  if (body.pricing && typeof body.pricing === 'object') {
    const saved = []
    for (const ground of GROUNDS) {
      const values = body.pricing[ground]
      if (!values) continue
      const numbers = ['weekdayMorning', 'weekendMorning', 'nightPerHour', 'blockHours'].map((key) =>
        Number(values[key]),
      )
      if (numbers.slice(0, 3).some((n) => !Number.isFinite(n) || n < 0)) {
        return fail(`Invalid rate for ${ground} ground`, 422)
      }
      saved.push(await savePricing(ground, { ...values, blockHours: numbers[3] || 3 }))
    }
    if (!saved.length && !body.specials && !body.removeSpecial) return fail('Nothing to save', 422)
    return ok({ saved })
  }

  return ok({})
}
