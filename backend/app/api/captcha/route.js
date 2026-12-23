import { createCaptcha } from '@/lib/security'
import { ok, limit } from '@/lib/http'

/** Simple self-hosted spam check: a signed one-question challenge. */
export async function GET(request) {
  const throttled = limit(request, { limit: 60, windowSeconds: 60, bucket: 'captcha' })
  if (throttled) return throttled
  return ok(createCaptcha())
}
