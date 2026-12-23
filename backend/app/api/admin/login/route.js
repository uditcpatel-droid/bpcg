import crypto from 'node:crypto'
import {
  ADMIN_COOKIE,
  OTP_COOKIE,
  adminPasswordIsConfigured,
  checkAdminPassword,
  clearCookie,
  createAdminSession,
  parseCookies,
  readAdminSession,
  sessionCookie,
  sign,
  verify,
} from '@/lib/security'
import { sendOtpToOwner } from '@/lib/notify'
import { getSettings } from '@/lib/repo'
import { fail, limit, ok, readBody, sameOrigin } from '@/lib/http'

/** Password is always required; OTP is an optional second factor. */
function otpEnabled() {
  return process.env.ADMIN_OTP_REQUIRED === 'true' && adminPasswordIsConfigured()
}

export async function GET(request) {
  const signedIn = Boolean(readAdminSession(request.headers.get('cookie') ?? ''))
  return ok({ signedIn, passwordConfigured: adminPasswordIsConfigured(), otpRequired: otpEnabled() })
}

export async function POST(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const throttled = limit(request, { limit: 6, windowSeconds: 300, bucket: 'admin_login' })
  if (throttled) return throttled

  const body = await readBody(request)
  if (body.otp) return completeOtpLogin(request, String(body.otp))

  if (!adminPasswordIsConfigured()) {
    return fail('Set ADMIN_PASSWORD (or ADMIN_PASSWORD_HASH) in your environment to use the admin panel.', 500)
  }
  if (!(await checkAdminPassword(body.password))) return fail('Wrong password', 401)
  if (!otpEnabled()) return grantSession()

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
  const delivered = await sendOtpToOwner({ code, settings: await getSettings() })
  if (!delivered.delivered) {
    // No Telegram/email/WhatsApp configured yet: fall back to the password-only login.
    return grantSession({ warning: 'OTP could not be sent (no owner channel configured), signed in with password only.' })
  }
  const response = ok({ otpRequired: true, hint: 'Code sent to the owner Telegram / email / WhatsApp.' })
  response.headers.append(
    'set-cookie',
    sessionCookie(OTP_COOKIE, sign({ otp: code, exp: Math.floor(Date.now() / 1000) + 300 }), { maxAge: 300 }),
  )
  return response
}

async function completeOtpLogin(request, submitted) {
  const cookies = new Map(parseCookies(request.headers.get('cookie') ?? ''))
  const pending = verify(cookies.get(OTP_COOKIE))
  if (!pending?.otp) return fail('Start the login again', 400)
  if (!equalCode(String(pending.otp), submitted)) return fail('Wrong code', 401)
  return grantSession({ otpVerified: true })
}

function equalCode(a, b) {
  const bufA = Buffer.from(a.padEnd(12))
  const bufB = Buffer.from(b.padEnd(12))
  return crypto.timingSafeEqual(bufA, bufB)
}

function grantSession(extra = {}) {
  const response = ok({ signedIn: true, ...extra })
  response.headers.append('set-cookie', sessionCookie(ADMIN_COOKIE, createAdminSession()))
  response.headers.append('set-cookie', clearCookie(OTP_COOKIE))
  return response
}

export async function DELETE(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const response = ok({ loggedOut: true })
  response.headers.append('set-cookie', clearCookie(ADMIN_COOKIE))
  response.headers.append('set-cookie', clearCookie(OTP_COOKIE))
  return response
}
