import { addPhoto, deletePhoto, listPhotos } from '@/lib/repo'
import { clean } from '@/lib/security'
import { fail, ok, readBody, requireAdmin, sameOrigin } from '@/lib/http'

export async function GET(request) {
  const denied = requireAdmin(request)
  if (denied) return denied
  return ok({ photos: await listPhotos() })
}

export async function POST(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const denied = requireAdmin(request)
  if (denied) return denied
  const body = await readBody(request)

  const url = clean(body.url, 600)
  if (!/^(https?:\/\/|\/|data:)/.test(url)) return fail('Photo must be a URL or an uploaded file path', 422)
  const photo = await addPhoto({
    url,
    caption: clean(body.caption, 120),
    ground: ['big', 'small', 'any'].includes(body.ground) ? body.ground : 'any',
    order: Number.isFinite(Number(body.order)) ? Number(body.order) : undefined,
  })
  return ok({ photo, photos: await listPhotos() })
}

export async function DELETE(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const denied = requireAdmin(request)
  if (denied) return denied
  const id = request.nextUrl.searchParams.get('id')
  if (!id) return fail('Photo id required', 422)
  const removed = await deletePhoto(id)
  return ok({ removed: removed.deletedCount })
}
