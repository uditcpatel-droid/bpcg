'use client'

import { useState } from 'react'
import { useApp, money } from './AppProvider'
import { ExternalLinkIcon, LockIcon } from './Icons'

/** Shared Razorpay.me payment step for BookingWizard and pending BookingCard views. */
export default function RazorpayMeBox({
  bookingCode,
  phone,
  amountDueNow,
  paymentMode,
  razorpayMeUrl,
  autoFilled = false,
  lockMinutes,
  onSubmitted,
  onCancelled,
}) {
  const { t } = useApp()
  const [paymentRef, setPaymentRef] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')

  async function copyText(label, value) {
    try {
      await navigator.clipboard.writeText(String(value))
      setCopied(label)
      setTimeout(() => setCopied(''), 1800)
    } catch {
      // Clipboard API may be unavailable on non-HTTPS previews.
    }
  }

  async function submitReference(event) {
    event.preventDefault()
    const cleaned = paymentRef.trim()
    if (cleaned.length < 6) {
      setError('Enter a valid Razorpay Payment ID or UPI reference (at least 6 characters).')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/booking/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          bookingCode,
          phone,
          paymentReference: cleaned,
        }),
      })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error || 'Could not submit payment reference')
      onSubmitted?.(data.booking)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function cancelHold() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/booking/verify', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          bookingCode,
          phone,
          reason: 'Payment cancelled by customer',
        }),
      })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error || 'Could not release slot')
      onCancelled?.(data.booking)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const isAdvance = paymentMode === 'advance'
  const isStaticHandle = /^https:\/\/razorpay\.me\//i.test(String(razorpayMeUrl ?? '')) && !autoFilled

  return (
    <div className="space-y-4 rounded-2xl border border-brand-200 bg-brand-50/55 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow text-brand-800">
            {t('book.payViaRazorpayMe')} · {isAdvance ? t('book.payBookingAmount') : t('book.payFullAmount')}
          </p>
          <p className="mt-1 flex flex-wrap items-baseline gap-2">
            <span className="font-stadium text-[1.65rem] leading-none text-brand-950 tabular">
              {money(amountDueNow)}
            </span>
            <span className="font-mono text-[13px] font-semibold text-slate-600">{bookingCode}</span>
          </p>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            className="compact border border-brand-200 bg-white text-brand-900 hover:bg-brand-50"
            onClick={() => copyText('amount', Math.round(Number(amountDueNow) || 0))}
          >
            {copied === 'amount' ? 'Copied' : `Copy ₹${Math.round(Number(amountDueNow) || 0)}`}
          </button>
          <button
            type="button"
            className="compact border border-brand-200 bg-white text-brand-900 hover:bg-brand-50"
            onClick={() => copyText('code', bookingCode)}
          >
            {copied === 'code' ? 'Copied' : 'Copy ID'}
          </button>
        </div>
      </div>

      {isStaticHandle ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] leading-snug text-amber-900">
          {t('book.razorpayMeManualAmountNote', { amount: money(amountDueNow) })}
        </p>
      ) : null}

      <ol className="list-decimal space-y-1.5 pl-5 text-[13px] leading-relaxed text-slate-700">
        <li>
          {autoFilled ? (
            <>
              Tap <strong>{t('book.openRazorpayMe')}</strong> and pay the pre-filled amount{' '}
              <strong className="tabular">{money(amountDueNow)}</strong>.
            </>
          ) : (
            <>
              Tap <strong>{t('book.openRazorpayMe')}</strong> and enter{' '}
              <strong className="tabular">{money(amountDueNow)}</strong>.
            </>
          )}
        </li>
        <li>
          Add Booking ID <strong className="font-mono">{bookingCode}</strong> in the payment note/purpose if shown.
        </li>
        <li>{t('book.razorpayMeHint')}</li>
      </ol>

      <a
        href={razorpayMeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-primary btn-lg w-full text-center"
      >
        {t('book.openRazorpayMe')} · {money(amountDueNow)}
        <ExternalLinkIcon className="h-4 w-4" />
      </a>

      <form onSubmit={submitReference} className="space-y-3 border-t border-brand-200/80 pt-4">
        <div>
          <label htmlFor={`payref-${bookingCode}`} className="mb-1.5 block">
            {t('book.paymentRefLabel')} *
          </label>
          <input
            id={`payref-${bookingCode}`}
            required
            minLength={6}
            maxLength={64}
            placeholder={t('book.paymentRefPlaceholder')}
            value={paymentRef}
            onChange={(e) => setPaymentRef(e.target.value)}
          />
        </div>

        {error ? <p className="field-error">{error}</p> : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="btn btn-lime flex-1"
            disabled={busy || paymentRef.trim().length < 6}
          >
            {busy ? t('book.processing') : t('book.submitPaymentRef')}
          </button>
          {onCancelled ? (
            <button type="button" className="btn btn-outline" disabled={busy} onClick={cancelHold}>
              {t('book.cancelHold')}
            </button>
          ) : null}
        </div>
      </form>

      {lockMinutes ? (
        <p className="inline-flex items-center gap-1.5 text-[12px] text-slate-600">
          <LockIcon className="h-3.5 w-3.5 text-brand-700" />
          Slot is held for {lockMinutes} minutes while you complete payment.
        </p>
      ) : null}
    </div>
  )
}
