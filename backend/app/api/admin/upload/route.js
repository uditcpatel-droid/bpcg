import path from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import crypto from 'node:crypto'
import { fail, ok, requireAdmin } from '@/lib/http'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' }

/**
 * Server-side photo upload for self-hosting (writes to backend/public/uploads).
 * On ephemeral/read-only hosts (like Render free tier restarts or Vercel), paste an
 * external image URL instead (Cloudinary, ImgBB, S3, or your own host) in the content manager.
 */
export async function POST(request) {
  const denied = requireAdmin(request)
  if (denied) return denied

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return fail('Choose an image file first', 422)
  if (!ALLOWED[file.type]) return fail('Only JPG, PNG, WEBP or AVIF images are allowed', 422)
  if (file.size > MAX_BYTES) return fail('Image is larger than 5 MB. Resize it first.', 422)

  const buffer = Buffer.from(await file.arrayBuffer())
  const name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ALLOWED[file.type]}`
  const dir = path.join(process.cwd(), 'public', 'uploads')
  try {
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, name), buffer)
  } catch {
    return fail(
      'This host has a read-only filesystem (Vercel serverless). Upload the photo to Cloudinary / ImgBB / S3 and paste the image URL instead.',
      501,
    )
  }
  return ok({ url: `/uploads/${name}`, bytes: file.size })
}
