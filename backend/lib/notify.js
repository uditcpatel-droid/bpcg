import { getSettings, logNotification, releaseLocksForBooking } from './repo.js'
import { prettyDate, prettyRange, rupees } from './time.js'
import { GROUND_LABELS } from './defaults.js'

const TIMEOUT_MS = 8000

async function post(url, { headers, body, json = true }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: json ? JSON.stringify(body) : body,
      signal: controller.signal,
    })
    const text = await res.text()
    return { ok: res.ok, status: res.status, text }
  } catch (error) {
    return { ok: false, status: 0, text: String(error?.message ?? error) }
  } finally {
    clearTimeout(timer)
  }
}

const waDigits = (phone) => String(phone ?? '').replace(/\D/g, '').replace(/^0+/, '')

/** Personal WhatsApp click-to-chat link (works for humans, not for automated sends). */
export function whatsappChatLink(phone, message) {
  return `https://wa.me/${waDigits(phone)}?text=${encodeURIComponent(message)}`
}

/* ------------------------------ channels ---------------------------------- */

async function sendTelegram(text, chatId) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token || !chatId) return { skipped: 'telegram not configured' }
  return post(`https://api.telegram.org/bot${token}/sendMessage`, {
    headers: { 'content-type': 'application/json' },
    body: { chat_id: chatId, text, parse_mode: 'plain' },
  })
}

async function sendWhatsAppCloud(phone, text) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  if (!token || !phoneNumberId || !phone) return { skipped: 'whatsapp cloud api not configured' }
  return post(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: { messaging_product: 'whatsapp', to: waDigits(phone), type: 'text', text: { body: text } },
  })
}

async function sendEmail({ to, subject, text }) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey || !to) return { skipped: 'email not configured' }
  return post('https://api.resend.com/emails', {
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: {
      from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
      to: [to],
      subject,
      text,
    },
  })
}

async function sendEmailWithAttachment({ to, subject, text, filename, base64, contentType }) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey || !to) return { skipped: 'email not configured' }
  return post('https://api.resend.com/emails', {
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: {
      from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
      to: [to],
      subject,
      text,
      attachments: [{ filename, content: base64, content_type: contentType }],
    },
  })
}

/** Optional daily Excel summary for the owner (used by /api/cron/daily-summary). */
export async function sendDailyExcelReport({ buffer, filename, dateLabel, stats }) {
  const settings = await getSettings()
  const to = settings.owner?.email
  if (!to) return { skipped: 'no owner email' }
  const summary = [
    `BPCG daily booking summary for ${dateLabel}`,
    `Bookings: ${stats.count}`,
    `Collected: ${rupees(stats.collected)}`,
    `Booked value: ${rupees(stats.booked)}`,
    `Balance pending: ${rupees(stats.balance)}`,
    '',
    'Full sheet attached.',
  ].join('\n')
  return sendEmailWithAttachment({
    to,
    subject: `BPCG daily summary ${dateLabel}`,
    text: summary,
    filename,
    base64: Buffer.from(buffer).toString('base64'),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

async function sendSms(phone, text) {
  const key = process.env.TWILIO_AUTH_TOKEN
  const sid = process.env.TWILIO_ACCOUNT_SID
  const from = process.env.TWILIO_MESSAGES_SERVICE_SID
  if (!key || !sid || !from || !phone) return { skipped: 'sms not configured' }
  const body = new URLSearchParams({ To: `+91${waDigits(phone)}`, From: from, Body: text })
  return post(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    headers: {
      authorization: `Basic ${Buffer.from(`${sid}:${key}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body,
    json: false,
  })
}

async function sendOwnerWebhook(payload) {
  const url = process.env.OWNER_WEBHOOK_URL
  if (!url) return { skipped: 'no generic webhook configured' }
  return post(url, { headers: { 'content-type': 'application/json' }, body: payload })
}

/* ------------------------------ message bodies ------------------------------- */

export function bookingMessage(booking, { includeAmount = true } = {}) {
  const lines = [
    `BPCG Cricket Ground – Booking ${booking.status === 'confirmed' ? 'confirmed' : booking.status.replace('_', ' ')}`,
    `Booking ID: ${booking.bookingCode}`,
    `Date: ${prettyDate(booking.date)}`,
    `Ground: ${GROUND_LABELS[booking.ground] ?? booking.ground}`,
    `Time: ${prettyRange(booking.startTime, booking.endTime)} (IST)`,
    `Hours: ${booking.hours}`,
    `Customer: ${booking.customer?.name} (${booking.customer?.phone})`,
  ]
  if (includeAmount) {
    lines.push(
      `Total: ${rupees(booking.totalAmount)}  |  Paid: ${rupees(booking.amountPaid)}  |  Balance: ${rupees(booking.totalAmount - booking.amountPaid)}`,
      `Payment: ${booking.paymentStatus}${booking.razorpay?.paymentId ? ` (${booking.razorpay.paymentId})` : ''}`,
    )
  }
  if (booking.customer?.notes) lines.push(`Notes: ${booking.customer.notes}`)
  return lines.join('\n')
}

/* -------------------------------- events ----------------------------------- */

/**
 * Owner alert on a new/confirmed booking: WhatsApp Cloud API when configured,
 * otherwise free Telegram / email / webhook fallbacks. Everything is fire-and-forget:
 * a failed channel never blocks the booking.
 */
export async function notifyBookingConfirmed(booking, { stage = 'confirmed' } = {}) {
  const settings = await getSettings()
  const ownerPhone = settings.owner?.whatsappNumber || settings.whatsappNumber || settings.phones?.[0]
  const suffix =
    stage === 'pending_verification'
      ? '\n(Razorpay.me payment reference submitted — verify in Razorpay dashboard and confirm in Admin → Bookings)'
      : stage === 'pending'
        ? '\n(advance payment received)'
        : ''
  const text = bookingMessage(booking) + suffix
  const isVerification = stage === 'pending_verification'
  const channels = {
    ownerWhatsapp: await sendWhatsAppCloud(ownerPhone, text),
    ownerTelegram: await sendTelegram(text, settings.owner?.telegramChatId),
    ownerEmail: await sendEmail({
      to: settings.owner?.email,
      subject: isVerification
        ? `Verify Razorpay.me payment ${booking.bookingCode} – ${prettyDate(booking.date)}`
        : `New booking ${booking.bookingCode} – ${prettyDate(booking.date)}`,
      text,
    }),
    ownerWebhook: await sendOwnerWebhook({
      event: isVerification ? 'booking.payment_submitted' : 'booking.confirmed',
      booking,
    }),
    customerWhatsapp:
      !isVerification && settings.customerNotify?.whatsapp
        ? await sendWhatsAppCloud(booking.customer?.phone, text)
        : { skipped: isVerification ? 'awaiting verification' : 'customer whatsapp disabled' },
    customerSms:
      !isVerification && settings.customerNotify?.sms
        ? await sendSms(booking.customer?.phone, text)
        : { skipped: isVerification ? 'awaiting verification' : 'customer sms disabled' },
    customerEmail:
      !isVerification && settings.customerNotify?.email && booking.customer?.email
        ? await sendEmail({
          to: booking.customer.email,
          subject: `Your booking ${booking.bookingCode} is confirmed`,
          text,
        })
        : { skipped: isVerification ? 'awaiting verification' : 'no customer email' },
  }

  await logNotification({
    kind: isVerification ? 'payment_submitted' : 'booking_confirmed',
    title: isVerification ? `Verify payment ${booking.bookingCode}` : `Booking ${booking.bookingCode}`,
    body: text,
    bookingCode: booking.bookingCode,
    channels: summarize(channels),
  })
  return channels
}

export async function notifyPaymentFailure(booking, reason) {
  const settings = await getSettings()
  const text = `Payment FAILED for booking ${booking.bookingCode}\n${booking.customer?.name} (${booking.customer?.phone})\n${prettyDate(booking.date)} ${prettyRange(booking.startTime, booking.endTime)} – ${GROUND_LABELS[booking.ground]}\nAmount: ${rupees(booking.amountDueNow)}\nReason: ${reason}`
  const channels = {
    ownerWhatsapp: await sendWhatsAppCloud(settings.owner?.whatsappNumber || settings.whatsappNumber, text),
    ownerTelegram: await sendTelegram(text, settings.owner?.telegramChatId),
    ownerEmail: await sendEmail({ to: settings.owner?.email, subject: `Payment failed – ${booking.bookingCode}`, text }),
    ownerWebhook: await sendOwnerWebhook({ event: 'payment.failed', booking: booking.bookingCode, reason }),
  }
  await logNotification({
    kind: 'payment_failed',
    title: `Payment failed ${booking.bookingCode}`,
    body: text,
    bookingCode: booking.bookingCode,
    channels: summarize(channels),
  })
  await releaseLocksForBooking(booking)
  return channels
}

export async function notifyCancellationRequest(booking, reason) {
  const settings = await getSettings()
  const text = `Cancellation REQUESTED by ${booking.customer?.name} (${booking.customer?.phone})\nBooking ${booking.bookingCode} – ${prettyDate(booking.date)} ${prettyRange(booking.startTime, booking.endTime)} ${GROUND_LABELS[booking.ground]}\nReason: ${reason || 'not given'}\nApprove from the admin panel.`
  const channels = {
    ownerWhatsapp: await sendWhatsAppCloud(settings.owner?.whatsappNumber || settings.whatsappNumber, text),
    ownerTelegram: await sendTelegram(text, settings.owner?.telegramChatId),
    ownerEmail: await sendEmail({ to: settings.owner?.email, subject: `Cancellation request ${booking.bookingCode}`, text }),
    ownerWebhook: await sendOwnerWebhook({ event: 'cancellation.requested', booking: booking.bookingCode, reason }),
  }
  await logNotification({
    kind: 'cancellation_request',
    title: `Cancellation request ${booking.bookingCode}`,
    body: text,
    bookingCode: booking.bookingCode,
    channels: summarize(channels),
  })
  return channels
}

export async function sendReminder(booking) {
  const settings = await getSettings()
  const text = `Reminder: your cricket booking ${booking.bookingCode} at ${GROUND_LABELS[booking.ground] ?? booking.ground} starts at ${prettyRange(booking.startTime, booking.endTime)} (IST).`
  const channels = {
    whatsapp: settings.customerNotify?.whatsapp
      ? await sendWhatsAppCloud(booking.customer?.phone, text)
      : { skipped: 'disabled' },
    sms: settings.customerNotify?.sms ? await sendSms(booking.customer?.phone, text) : { skipped: 'disabled' },
    email: booking.customer?.email
      ? await sendEmail({ to: booking.customer.email, subject: `Booking reminder ${booking.bookingCode}`, text })
      : { skipped: 'no email' },
  }
  return channels
}

export async function sendOtpToOwner({ code, settings }) {
  const text = `BPCG admin login code: ${code}\nIf this was not you, change the admin password immediately.`
  const channels = {
    telegram: await sendTelegram(text, settings?.owner?.telegramChatId),
    email: await sendEmail({ to: settings?.owner?.email, subject: 'Your admin login code', text }),
    whatsapp: await sendWhatsAppCloud(settings?.owner?.whatsappNumber || settings?.whatsappNumber, text),
  }
  const delivered = Object.values(channels).some((r) => r && r.ok)
  return { delivered, channels }
}

function summarize(channels) {
  const out = {}
  for (const [name, result] of Object.entries(channels)) {
    out[name] = result?.skipped ? 'skipped' : result?.ok ? 'sent' : `failed:${result?.status ?? 'network'}`
  }
  return out
}
