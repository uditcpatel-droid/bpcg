import crypto from 'node:crypto'
import Razorpay from 'razorpay'

const keyId = process.env.RAZORPAY_KEY_ID
const keySecret = process.env.RAZORPAY_KEY_SECRET

export function razorpayIsConfigured() {
  return Boolean(keyId && keySecret)
}

let client = null
function getClient() {
  if (!razorpayIsConfigured()) throw new Error('Razorpay keys are not configured')
  client ??= new Razorpay({ key_id: keyId, key_secret: keySecret })
  return client
}

export function publicRazorpayConfig() {
  return {
    configured: razorpayIsConfigured(),
    keyId: keyId ?? null,
    // Without keys the app uses the configured Razorpay.me link or offline/test mode.
    simulated: !razorpayIsConfigured(),
  }
}

const ALLOWED_PAYMENT_HOSTS = new Set(['razorpay.me', 'rzp.io', 'pages.razorpay.com'])

/** Validates and normalizes an admin-configured Razorpay payment link (or returns ''). */
export function normalizeRazorpayMeUrl(raw) {
  const trimmed = String(raw ?? '').trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return ''
    if (!ALLOWED_PAYMENT_HOSTS.has(parsed.hostname.toLowerCase())) return ''
    return parsed.toString()
  } catch {
    return ''
  }
}

const PAYMENT_REF_RE = /^[A-Za-z0-9_.-]{6,64}$/

export function isValidPaymentReference(ref) {
  return PAYMENT_REF_RE.test(String(ref ?? '').trim())
}

/** Creates a Razorpay order for the amount that is due right now (paise). */
export async function createOrder({ amount, receipt, notes }) {
  const order = await getClient().orders.create({
    amount: Math.round(Number(amount) * 100),
    currency: 'INR',
    receipt: String(receipt).slice(0, 40),
    notes,
  })
  return order
}

export function verifyPaymentSignature({ orderId, paymentId, signature }) {
  const expected = crypto
    .createHmac('sha256', keySecret ?? '')
    .update(`${orderId}|${paymentId}`)
    .digest('hex')
  return safeEqual(expected, String(signature ?? ''))
}

export function verifyWebhookSignature(payload, signatureHeader) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) return false
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex')
  return safeEqual(expected, String(signatureHeader ?? ''))
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a))
  const bufB = Buffer.from(String(b))
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export async function fetchPayment(paymentId) {
  return getClient().payments.fetch(paymentId)
}
