import { clearSettingsCache, getSettings, saveSettings } from '@/lib/repo'
import { normalizeRazorpayMeUrl } from '@/lib/razorpay'
import { TIME_RE, clean } from '@/lib/security'
import { fail, ok, readBody, requireAdmin, sameOrigin } from '@/lib/http'

export async function GET(request) {
  const denied = requireAdmin(request)
  if (denied) return denied
  return ok({ settings: await getSettings() })
}

function sanitizePhones(list) {
  const phones = (Array.isArray(list) ? list : String(list ?? '').split(/[,\n]/))
    .map((p) => String(p).replace(/\D/g, '').replace(/^(\+?91)/, ''))
    .filter((p) => p.length >= 10)
    .slice(0, 5)
  return phones
}

function sanitizeFacilities(list) {
  const items = Array.isArray(list) ? list : String(list ?? '').split(/[,\n]/)
  return items
    .map((item) => (typeof item === 'string' ? { key: clean(item, 24).toLowerCase().replace(/[^a-z0-9]+/g, '_'), label: clean(item, 40) } : item))
    .filter((item) => item?.label)
    .slice(0, 12)
}

function sanitizeGrounds(list) {
  if (!Array.isArray(list)) return null
  return list.slice(0, 6).map((g) => ({
    key: clean(g.key, 16).toLowerCase(),
    label: clean(g.label, 40),
    size: clean(g.size, 20),
    note: clean(g.note, 120),
  }))
}

/**
 * Content manager + payment settings + notification settings + time windows.
 * Whitelisted keys only, so a client can never inject arbitrary config.
 */
export async function PATCH(request) {
  if (!sameOrigin(request)) return fail('Cross-origin request blocked', 403)
  const denied = requireAdmin(request)
  if (denied) return denied

  const body = await readBody(request)
  const patch = {}

  if (body.content) {
    const c = body.content
    if (c.businessName !== undefined) patch.businessName = clean(c.businessName, 120)
    if (c.shortName !== undefined) patch.shortName = clean(c.shortName, 40)
    if (c.tagline !== undefined) patch.tagline = clean(c.tagline, 160)
    if (c.phones !== undefined) patch.phones = sanitizePhones(c.phones)
    if (c.whatsappNumber !== undefined) patch.whatsappNumber = sanitizePhones(c.whatsappNumber)[0] ?? ''
    if (c.instagramHandle !== undefined) patch.instagramHandle = clean(c.instagramHandle, 40).replace(/^@/, '')
    if (c.mapsUrl !== undefined) patch.mapsUrl = clean(c.mapsUrl, 300)
    if (c.mapsEmbedQuery !== undefined) patch.mapsEmbedQuery = clean(c.mapsEmbedQuery, 200)
    if (c.facilities !== undefined) patch.facilities = sanitizeFacilities(c.facilities)
    if (c.grounds !== undefined) patch.grounds = sanitizeGrounds(c.grounds) ?? undefined
    if (c.announcement !== undefined) patch.announcement = clean(c.announcement, 240)
    if (c.cancellationPolicy !== undefined) patch.cancellationPolicy = clean(c.cancellationPolicy, 1500)
  }

  if (body.windows) {
    for (const key of ['morningWindow', 'nightWindow']) {
      const value = body.windows[key]
      if (!value || !TIME_RE.test(value.start) || !TIME_RE.test(value.end)) {
        return fail(`${key}: use HH:MM (24h) times`, 422)
      }
      if (value.start === value.end) return fail(`${key}: start and end must differ`, 422)
      patch[key] = { start: value.start, end: value.end }
    }
    if (body.windows.morningBlockHours !== undefined) {
      const block = Number(body.windows.morningBlockHours)
      if (!Number.isFinite(block) || block < 1 || block > 8) return fail('Morning block must be 1–8 hours', 422)
      patch.morningBlockHours = block
    }
    if (body.windows.maxAdvanceDays !== undefined) patch.maxAdvanceDays = Math.min(365, Math.max(1, Number(body.windows.maxAdvanceDays) || 60))
    if (body.windows.slotLockMinutes !== undefined) patch.slotLockMinutes = Math.min(60, Math.max(2, Number(body.windows.slotLockMinutes) || 10))
    if (body.windows.reminderHoursBefore !== undefined) patch.reminderHoursBefore = Math.min(48, Math.max(0, Number(body.windows.reminderHoursBefore) ?? 3))
  }

  if (body.payment) {
    const p = body.payment
    const mode = p.mode === 'full' ? 'full' : 'advance'
    const advanceType = p.advanceType === 'fixed' ? 'fixed' : 'percent'
    const advanceValue = Math.max(0, Number(p.advanceValue) || 0)
    if (mode === 'advance' && advanceType === 'percent' && (advanceValue <= 0 || advanceValue > 100)) {
      return fail('Advance percentage must be between 1 and 100', 422)
    }
    if (mode === 'advance' && advanceType === 'fixed' && advanceValue <= 0) {
      return fail('Advance amount must be more than 0', 422)
    }
    const rawRazorpayMe = p.razorpayMeUrl !== undefined ? String(p.razorpayMeUrl).trim() : undefined
    const razorpayMeUrl = rawRazorpayMe ? normalizeRazorpayMeUrl(rawRazorpayMe) : ''
    if (rawRazorpayMe && !razorpayMeUrl) {
      return fail('Payment link must be an HTTPS URL on razorpay.me, rzp.io, or pages.razorpay.com', 422)
    }
    const rawAdvanceUrl = p.advancePaymentUrl !== undefined ? String(p.advancePaymentUrl).trim() : undefined
    const advancePaymentUrl = rawAdvanceUrl ? normalizeRazorpayMeUrl(rawAdvanceUrl) : ''
    if (rawAdvanceUrl && !advancePaymentUrl) {
      return fail('Advance payment link must be an HTTPS URL on razorpay.me, rzp.io, or pages.razorpay.com', 422)
    }
    patch.payment = {
      onlineEnabled: p.onlineEnabled !== false,
      allowCashBooking: p.allowCashBooking !== false,
      allowCustomerChoice: p.allowCustomerChoice !== false,
      mode,
      advanceType,
      advanceValue,
      ...(p.razorpayMeUrl !== undefined ? { razorpayMeUrl } : {}),
      ...(p.advancePaymentUrl !== undefined ? { advancePaymentUrl } : {}),
    }
  }

  if (body.owner) {
    const o = body.owner
    patch.owner = {
      whatsappNumber: o.whatsappNumber !== undefined ? sanitizePhones(o.whatsappNumber)[0] ?? '' : undefined,
      email: o.email !== undefined ? clean(o.email, 120) : undefined,
      telegramChatId: o.telegramChatId !== undefined ? clean(o.telegramChatId, 40) : undefined,
      notifyOn: o.notifyOn ?? undefined,
    }
  }

  if (body.customerNotify) {
    patch.customerNotify = {
      whatsapp: body.customerNotify.whatsapp !== false,
      email: body.customerNotify.email !== false,
      sms: Boolean(body.customerNotify.sms),
    }
  }

  if (body.languages) {
    patch.languages = ['en', 'hi', 'gu'].filter((code) => body.languages.includes(code))
  }

  if (!Object.keys(patch).length) return fail('Nothing to update', 422)
  const saved = await saveSettings(patch)
  clearSettingsCache()
  return ok({ settings: saved })
}
