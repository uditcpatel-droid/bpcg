import { NextResponse } from 'next/server'
import { readAdminSession, rateLimit, clientIp, parseCookies } from './security.js'

export function fail(message, status = 400, extra = {}) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status })
}

export function ok(data = {}) {
  return NextResponse.json({ ok: true, ...data })
}

const COOKIE_HEADER = 'cookie'

/** Guard for /api/admin/* routes. Returns a NextResponse when the caller is not allowed. */
export function requireAdmin(request) {
  const session = readAdminSession(request.headers.get(COOKIE_HEADER) ?? '')
  if (!session) return fail('Admin login required', 401)
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  return null
}

const DEFAULT_ALLOWED_ORIGINS = [
  'https://bpcgahmedabad.com',
  'https://www.bpcgahmedabad.com',
  ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3005', 'http://127.0.0.1:3005']),
]

function allowedOrigins() {
  return [...DEFAULT_ALLOWED_ORIGINS, process.env.FRONTEND_URL, ...(process.env.ALLOWED_ORIGINS || '').split(',')]
    .map((value) => String(value ?? '').trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

/** Basic CSRF protection: allow our own host, proxied forwarded host, or configured frontend origins. */
export function sameOrigin(request) {
  const origin = request.headers.get('origin')
  if (!origin) return true // curl / server-to-server
  try {
    const normalized = origin.trim().replace(/\/+$/, '')
    const originHost = new URL(normalized).host
    if (originHost === new URL(request.url).host) return true
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
    if (forwardedHost && originHost === forwardedHost) return true
    return allowedOrigins().includes(normalized)
  } catch {
    return false
  }
}

export function limit(request, { limit: max = 30, windowSeconds = 60, bucket = 'default' } = {}) {
  const result = rateLimit(`${bucket}:${clientIp(request.headers)}`, { limit: max, windowSeconds })
  if (result.limited) {
    return fail(`Too many requests. Try again in ${result.retryAfter}s.`, 429, {
      retryAfter: result.retryAfter,
    })
  }
  return null
}

export async function readBody(request) {
  try {
    return await request.json()
  } catch {
    return {}
  }
}

export function cronAuthorized(request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const header = request.headers.get('authorization') ?? ''
  const token = header.replace(/^Bearer\s+/i, '') || request.nextUrl?.searchParams?.get('secret')
  return token === secret
}
