import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'

const SECRET =
  process.env.APP_SECRET ||
  crypto.createHash('sha256').update('bpcg-dev-secret-change-me').digest('hex')

export const ADMIN_COOKIE = 'bpcg_admin'
export const OTP_COOKIE = 'bpcg_otp'
export const CAPTCHA_COOKIE = 'bpcg_captcha'
const SESSION_TTL_SECONDS = Number(process.env.ADMIN_SESSION_HOURS || 8) * 3600

const b64 = (input) => Buffer.from(input).toString('base64url')
const unb64 = (input) => Buffer.from(input, 'base64url').toString('utf8')

export function sign(payload) {
  const body = b64(JSON.stringify(payload))
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url')
  return `${body}.${mac}`
}

export function verify(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null
  const [body, mac] = token.split('.')
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url')
  const a = Buffer.from(mac ?? '')
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(unb64(body))
    if (payload.exp && payload.exp * 1000 < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

export function createAdminSession(role = 'owner') {
  return sign({ sub: 'admin', role, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS })
}

export function readAdminSession(cookieHeader) {
  const raw = new Map(parseCookies(cookieHeader)).get(ADMIN_COOKIE)
  return verify(raw)
}

export function parseCookies(header = '') {
  return String(header)
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const index = part.indexOf('=')
      return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))]
    })
}

function cookieAttributes() {
  const raw = String(process.env.COOKIE_SAMESITE || 'Lax').trim().toLowerCase()
  const sameSite = raw === 'none' ? 'None' : raw === 'strict' ? 'Strict' : 'Lax'
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'None'
  return `HttpOnly; SameSite=${sameSite}${secure ? '; Secure' : ''}`
}

export function sessionCookie(name, value, { maxAge = SESSION_TTL_SECONDS, path = '/' } = {}) {
  return `${name}=${encodeURIComponent(value)}; Path=${path}; Max-Age=${maxAge}; ${cookieAttributes()}`
}

export function clearCookie(name, path = '/') {
  return `${name}=; Path=${path}; Max-Age=0; ${cookieAttributes()}`
}

function readAdminHash() {
  const raw = String(process.env.ADMIN_PASSWORD_HASH ?? '').trim()
  return raw ? raw.replace(/^['"]|['"]$/g, '') : ''
}

export async function checkAdminPassword(password) {
  const hash = readAdminHash()
  const plain = process.env.ADMIN_PASSWORD
  if (!hash && !plain) {
    // Fail closed: without a configured password the admin area is unreachable.
    return false
  }
  if (hash) return bcrypt.compare(String(password ?? ''), hash)
  return crypto.timingSafeEqual(
    Buffer.from(String(password ?? '').padEnd(64).slice(0, 64)),
    Buffer.from(String(plain).padEnd(64).slice(0, 64)),
  )
}

export function adminPasswordIsConfigured() {
  return Boolean(readAdminHash() || process.env.ADMIN_PASSWORD)
}

/* ---------------------------------- captcha --------------------------------- */

const CHALLENGES = [
  () => {
    const a = 2 + Math.floor(Math.random() * 8)
    const b = 1 + Math.floor(Math.random() * 8)
    return { question: `What is ${a} + ${b}?`, answer: a + b }
  },
  () => {
    const a = 6 + Math.floor(Math.random() * 9)
    const b = 1 + Math.floor(Math.random() * 5)
    return { question: `What is ${a} - ${b}?`, answer: a - b }
  },
  () => {
    const word = 'CRICKET'
    const index = 1 + Math.floor(Math.random() * (word.length - 2))
    return { question: `What is the ${index + 1}(th) letter of the word CRICKET?`, answer: word[index] }
  },
]

export function createCaptcha() {
  const build = CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)]()
  const token = sign({ cap: build.answer, exp: Math.floor(Date.now() / 1000) + 600 })
  return { token, question: build.question }
}

export function checkCaptcha(token, answer) {
  const payload = verify(token)
  if (!payload?.cap) return false
  return String(payload.cap).toLowerCase() === String(answer ?? '').trim().toLowerCase()
}

/* -------------------------------- rate limits ------------------------------- */

const buckets = new Map()

export function rateLimit(key, { limit = 20, windowSeconds = 60 } = {}) {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || now - bucket.start > windowSeconds * 1000) {
    buckets.set(key, { start: now, count: 1 })
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (now - v.start > windowSeconds * 2000) buckets.delete(k)
    }
    return { limited: false, remaining: limit - 1, retryAfter: 0 }
  }
  bucket.count += 1
  const retryAfter = Math.ceil((bucket.start + windowSeconds * 1000 - now) / 1000)
  return { limited: bucket.count > limit, remaining: Math.max(0, limit - bucket.count), retryAfter }
}

export function clientIp(headers) {
  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return headers.get('x-real-ip') || 'local'
}

/* -------------------------------- validation -------------------------------- */

export const PHONE_RE = /^[6-9]\d{9}$/
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const TIME_RE = /^([01]\d|2[0-4]):[0-5]\d$/

export function clean(value, max = 200) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max)
}

export function normalizePhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '')
  const local = digits.length > 10 ? digits.slice(-10) : digits
  return local
}

export function validateBookingInput(input) {
  const errors = []
  const name = clean(input.name, 80)
  const phone = normalizePhone(input.phone)
  const email = clean(input.email, 120)
  const notes = clean(input.notes, 400)

  if (name.length < 2) errors.push('Please enter your full name (minimum 2 characters).')
  if (!PHONE_RE.test(phone)) errors.push('Please enter a valid 10-digit Indian mobile number.')
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.push('Please enter a valid email or leave it blank.')
  if (!DATE_RE.test(String(input.date ?? ''))) errors.push('Please choose a valid date.')
  if (!['big', 'small'].includes(input.ground)) errors.push('Please choose a ground.')
  if (!['morning', 'night'].includes(input.session)) errors.push('Please choose a session.')
  if (!TIME_RE.test(String(input.startTime ?? ''))) errors.push('Please choose a valid start time.')
  const hours = Number(input.hours)
  if (!Number.isFinite(hours) || hours <= 0 || hours > 24) errors.push('Please choose a valid duration.')
  if (input.website) errors.push('Spam detected.') // honeypot
  const paymentChoice = input.paymentChoice === 'full' ? 'full' : input.paymentChoice === 'advance' ? 'advance' : undefined
  return { errors, value: { name, phone, email, notes, date: input.date, ground: input.ground, session: input.session, startTime: input.startTime, hours, paymentChoice } }
}
