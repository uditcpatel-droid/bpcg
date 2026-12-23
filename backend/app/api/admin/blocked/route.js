import { addBlocked, deleteBlocked, listBlocked } from '@/lib/repo'
import { DATE_RE, TIME_RE, clean } from '@/lib/security'
import { fail, ok, readBody, requireAdmin, sameOrigin } from '@/lib/http'

export async function GET(request) {
  const denied = requireAdmin(request)
  if (denied) return denied
  const params = request.nextUrl.searchParams
  return ok({
    blocked: await listBlocked({
      date: params.get('date') ?? undefined,
      ground: params.get('ground') ?? undefined,
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
    }),
  })
}

/** Rain, maintenance, tournament closures. Blocking a range hides those slots from customers. */
export async function POST(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const denied = requireAdmin(request)
  if (denied) return denied
  const body = await readBody(request)

  if (!DATE_RE.test(body.date ?? '')) return fail('Invalid date', 422)
  if (!['big', 'small'].includes(body.ground)) return fail('Invalid ground', 422)
  const startTime = TIME_RE.test(body.startTime ?? '') ? body.startTime : '00:00'
  const endTime = TIME_RE.test(body.endTime ?? '') ? body.endTime : '24:00'
  if (startTime >= endTime && !(startTime === '00:00' && endTime === '24:00')) {
    return fail('End time must be after start time', 422)
  }

  const entry = await addBlocked({
    date: body.date,
    ground: body.ground,
    session: ['morning', 'night', 'any'].includes(body.session) ? body.session : 'any',
    startTime,
    endTime,
    reason: clean(body.reason, 120) || 'Unavailable',
  })
  return ok({ blocked: entry })
}

export async function DELETE(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const denied = requireAdmin(request)
  if (denied) return denied
  const id = request.nextUrl.searchParams.get('id')
  if (!id) return fail('Blocked slot id required', 422)
  const removed = await deleteBlocked(String(id))
  return ok({ removed: removed.deletedCount })
}
