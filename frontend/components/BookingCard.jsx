'use client'

import { useState } from 'react'
import { useApp, money } from './AppProvider'
import RazorpayMeBox from './RazorpayMeBox'
import StatusBadge from './StatusBadge'
import { CalendarIcon, ClockIcon, ReceiptIcon, ShareIcon } from './Icons'

const CANCELLABLE = ['pending', 'confirmed', 'cancel_requested']

export default function BookingCard({ booking, phone, showActions = true, onChanged }) {
  const { t, settings, groundLabel } = useApp()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  if (!booking) return null
  const receiptUrl = `/api/receipt/${booking.bookingCode}?phone=${encodeURIComponent(phone ?? '')}`
  const calendarUrl = `/api/calendar/${booking.bookingCode}?phone=${encodeURIComponent(phone ?? '')}`
  const shareText = `Booking confirmed at ${settings.shortName || 'BPCG'}
Booking ID: ${booking.bookingCode}
${groundLabel(booking.ground)}
${booking.dateLabel} · ${booking.slotLabel} (${booking.hours} ${booking.hours > 1 ? t('book.hours') : t('book.hour')})
Total: ${money(booking.totalAmount)} · Paid: ${money(booking.amountPaid)}`

  async function submitCancellation() {
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch('/api/booking/cancel', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone, bookingCode: booking.bookingCode, reason }),
      })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error)
      setMessage(t('check.cancelSent'))
      setOpen(false)
      onChanged?.()
    } catch (e) {
      setMessage(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card rise overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-line bg-paper px-5 py-4">
        <div>
          <p className="eyebrow">{t('book.bookingId')}</p>
          <p className="mt-0.5 font-mono text-[15px] font-bold tracking-wide text-brand-950">
            {booking.bookingCode}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-1.5">
          <StatusBadge status={booking.status} />
          {booking.paymentStatus ? <StatusBadge status={booking.paymentStatus} prefix={t('check.payment')} /> : null}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-5 gap-y-4 px-5 py-5 text-[14px]">
        <div>
          <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            {t('section.grounds')}
          </dt>
          <dd className="mt-1 font-semibold text-slate-900">{groundLabel(booking.ground)}</dd>
        </div>
        <div>
          <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            {t('book.step1')}
          </dt>
          <dd className="mt-1 font-semibold text-slate-900 tabular">{booking.dateLabel}</dd>
        </div>
        <div>
          <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            {t('book.step3')}
          </dt>
          <dd className="mt-1 font-semibold text-slate-900 tabular">
            {booking.slotLabel} · {booking.hours} {booking.hours > 1 ? t('book.hours') : t('book.hour')}
          </dd>
        </div>
        <div>
          <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            {t('book.total')}
          </dt>
          <dd className="mt-1 font-stadium text-[1.2rem] leading-none text-brand-900 tabular">
            {money(booking.totalAmount)}
          </dd>
        </div>
        <div>
          <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            {t('book.payNow')}
          </dt>
          <dd className="mt-1 font-semibold text-slate-900 tabular">{money(booking.amountPaid)}</dd>
        </div>
        <div>
          <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            {t('book.balance')}
          </dt>
          <dd className="mt-1 font-semibold text-slate-900 tabular">{money(booking.balance)}</dd>
        </div>
        {booking.paymentId ? (
          <div className="col-span-2 border-t border-line pt-3">
            <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              {t('book.paymentRef')}
            </dt>
            <dd className="mt-1 font-mono text-[13px] font-semibold text-slate-800">{booking.paymentId}</dd>
          </div>
        ) : null}
      </dl>

      {booking.status === 'pending' && booking.paymentId ? (
        <p className="flex items-center gap-2 border-t border-amber-200 bg-amber-50 px-5 py-3 text-[13px] font-medium text-amber-900">
          <ClockIcon className="h-4 w-4 shrink-0 text-amber-700" />
          {t('book.pendingVerificationHint')}
        </p>
      ) : null}

      {booking.status === 'pending' &&
      !booking.paymentId &&
      settings.payment?.onlineEnabled &&
      (settings.payment?.razorpayMeUrl || settings.payment?.advancePaymentUrl) &&
      phone ? (() => {
        const isAdvanceDue = Number(booking.amountDueNow ?? booking.totalAmount) < Number(booking.totalAmount)
        const baseLink =
          isAdvanceDue && settings.payment?.advancePaymentUrl
            ? settings.payment.advancePaymentUrl
            : settings.payment?.razorpayMeUrl || settings.payment?.advancePaymentUrl
        const dueAmount = Math.round(Number(booking.amountDueNow ?? booking.totalAmount) || 0)
        const isPaymentPage = /^https:\/\/pages\.razorpay\.com\//i.test(String(baseLink ?? ''))
        let paymentLink = baseLink
        if (isPaymentPage && dueAmount > 0) {
          try {
            const u = new URL(baseLink)
            u.searchParams.set('amount', String(dueAmount))
            u.searchParams.set('phone', String(phone).replace(/\D/g, '').slice(-10))
            paymentLink = u.toString()
          } catch {
            paymentLink = baseLink
          }
        }
        return (
          <div className="border-t border-line p-5">
            <RazorpayMeBox
              bookingCode={booking.bookingCode}
              phone={phone}
              amountDueNow={dueAmount}
              paymentMode={isAdvanceDue ? 'advance' : 'full'}
              razorpayMeUrl={paymentLink}
              autoFilled={Boolean((isAdvanceDue && settings.payment?.advancePaymentUrl) || isPaymentPage)}
              onSubmitted={() => onChanged?.()}
              onCancelled={() => onChanged?.()}
            />
          </div>
        )
      })() : null}

      {showActions ? (
        <div className="flex flex-wrap gap-2 border-t border-line bg-slate-50/70 px-5 py-3.5">
          <a href={receiptUrl} className="btn btn-outline btn-sm" target="_blank" rel="noreferrer">
            <ReceiptIcon className="h-3.5 w-3.5" />
            {t('book.receipt')}
          </a>
          <a href={calendarUrl} className="btn btn-outline btn-sm">
            <CalendarIcon className="h-3.5 w-3.5" />
            {t('book.addToCalendar')}
          </a>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost btn-sm"
          >
            <ShareIcon className="h-3.5 w-3.5" />
            {t('book.shareWhatsapp')}
          </a>
          {CANCELLABLE.includes(booking.status) && phone ? (
            <button type="button" className="btn btn-ghost btn-sm ml-auto" onClick={() => setOpen((v) => !v)}>
              {t('check.cancel')}
            </button>
          ) : null}
        </div>
      ) : null}

      {open ? (
        <div className="space-y-3 border-t border-line bg-paper px-5 py-4">
          <label htmlFor={`reason-${booking.bookingCode}`} className="block">
            {t('check.cancelReason')}
          </label>
          <textarea
            id={`reason-${booking.bookingCode}`}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Rain, personal reasons…"
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={submitCancellation} disabled={busy}>
            {busy ? '…' : t('check.cancel')}
          </button>
        </div>
      ) : null}

      {message ? (
        <p className="border-t border-brand-200 bg-brand-50 px-5 py-2.5 text-[13px] font-semibold text-brand-900">
          {message}
        </p>
      ) : null}
    </div>
  )
}
