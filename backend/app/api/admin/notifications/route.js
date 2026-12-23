import { getStore } from '@/lib/store'
import { listNotifications } from '@/lib/repo'
import { ok, readBody, requireAdmin, sameOrigin } from '@/lib/http'

/**
 * Feeds the admin dashboard bell and the browser push notification: the page polls
 * this every few seconds and shows a system notification for new booking events.
 */
export async function GET(request) {
  const denied = requireAdmin(request)
  if (denied) return denied
  const sinceMs = Number(request.nextUrl.searchParams.get('since'))
  const all = await listNotifications(60)
  const items = Number.isFinite(sinceMs)
    ? all.filter((n) => new Date(n.createdAt).getTime() > sinceMs)
    : all
  return ok({
    notifications: items.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      body: n.body,
      bookingCode: n.bookingCode,
      read: n.read,
      channels: n.channels,
      createdAt: n.createdAt ? new Date(n.createdAt).getTime() : Date.now(),
    })),
    unread: all.filter((n) => !n.read).length,
    serverTime: Date.now(),
  })
}

export async function POST(request) {
  if (!sameOrigin(request)) return ok({})
  const denied = requireAdmin(request)
  if (denied) return denied
  const body = await readBody(request)
  const store = await getStore()
  const update = { $set: { read: true } }
  if (body.markAllRead) {
    await store.updateOne('notifications', { read: false }, update)
  } else if (body.id) {
    await store.updateOne('notifications', { id: String(body.id) }, update)
  }
  return ok({ done: true })
}
