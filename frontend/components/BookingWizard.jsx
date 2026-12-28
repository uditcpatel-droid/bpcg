'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useApp, money } from './AppProvider'
import DateStrip from './DateStrip'
import SlotList from './SlotList'
import PricingTable from './PricingTable'
import RazorpayMeBox from './RazorpayMeBox'
import { openRazorpayCheckout } from '@/lib/pay'
import { addDays, dayOfWeek, isFull24Hours } from '@/lib/time'
import { ArrowLeftIcon, ArrowRightIcon, LockIcon, RefreshIcon } from './Icons'

const STEPS = ['book.step1', 'book.step2', 'book.step3', 'book.step4']

function Stepper({ step, onJump }) {
  const { t } = useApp()
  return (
    <ol className="flex items-start gap-1.5 sm:gap-2">
      {STEPS.map((key, i) => {
        const index = i + 1
        const active = step === index
        const done = step > index
        return (
          <li key={key} className="flex min-w-0 flex-1 flex-col gap-1.5">
            <button
              type="button"
              disabled={index > step && !done}
              onClick={() => (index <= step ? onJump(index) : undefined)}
              aria-current={active ? 'step' : undefined}
              className={`h-1.5 w-full rounded-full transition-colors ${
                done || active ? 'bg-brand-800' : 'bg-line'
              }`}
            />
            <span
              className={`truncate text-[10.5px] font-semibold leading-snug sm:text-[11.5px] ${
                active ? 'text-brand-900' : done ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              {index}. {t(key)}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export default function BookingWizard({ initialGround }) {
  const { t, settings, pricing, groundLabel, today, maxDate } = useApp()
  const router = useRouter()
  const pendingStartRef = useRef(null)

  const [step, setStep] = useState(1)
  const [date, setDate] = useState('')
  const [ground, setGround] = useState(initialGround || '')
  const [session, setSession] = useState('morning')
  const [availability, setAvailability] = useState(null)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slot, setSlot] = useState(null)
  const [paymentChoice, setPaymentChoice] = useState('advance')
  const [quote, setQuote] = useState(null)
  const [customer, setCustomer] = useState({ name: '', phone: '', email: '', notes: '' })
  const [honeypot, setHoneypot] = useState('')
  const [captcha, setCaptcha] = useState(null)
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingPay, setPendingPay] = useState(null)

  useEffect(() => {
    if (!date && today) setDate(today)
  }, [today, date])

  useEffect(() => {
    if (initialGround) setGround(initialGround)
  }, [initialGround])

  // Re-load slots whenever the ground or date changes.
  useEffect(() => {
    if (!ground || !date) return
    let cancelled = false
    setSlotsLoading(true)
    setSlot(null)
    setQuote(null)
    fetch(`/api/public/availability?ground=${ground}&date=${date}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return
        if (!data.ok) throw new Error(data.error)
        setAvailability(data)
        if (pendingStartRef.current) {
          const target = pendingStartRef.current
          pendingStartRef.current = null
          const match = (data.slots ?? []).find(
            (s) => s.session === target.session && s.startTime === target.startTime && s.hours === 1 && s.available,
          )
          if (match) setSlot(match)
        }
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setSlotsLoading(false))
    return () => {
      cancelled = true
    }
  }, [ground, date])

  // Server-side price calculation for the chosen slot and payment option.
  useEffect(() => {
    if (!slot) return
    let cancelled = false
    fetch('/api/public/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ground,
        date,
        session: slot.session,
        startTime: slot.startTime,
        hours: slot.hours,
        paymentChoice,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return
        if (!data.ok) throw new Error(data.error)
        setQuote(data.quote)
      })
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [slot, ground, date, paymentChoice])

  const loadCaptcha = useCallback(() => {
    fetch('/api/captcha', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => data.ok && setCaptcha(data))
      .catch(() => setCaptcha(null))
  }, [])

  useEffect(() => {
    if (step === 4 && !captcha) loadCaptcha()
  }, [step, captcha, loadCaptcha])

  const sessionSlots = useMemo(() => {
    if (!availability) return null
    return { ...availability, slots: availability.slots.filter((s) => s.session === session) }
  }, [availability, session])

  const canNext =
    (step === 1 && date) ||
    (step === 2 && ground) ||
    (step === 3 && slot?.available) ||
    (step === 4 && customer.name.trim().length > 1 && /^[6-9]\d{9}$/.test(customer.phone.replace(/\D/g, '').slice(-10)))

  async function pay(event) {
    event?.preventDefault()
    if (!slot || !quote) return
    setBusy(true)
    setError('')
    let created = null
    try {
      const phoneDigits = customer.phone.replace(/\D/g, '').slice(-10)
      const res = await fetch('/api/booking/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: customer.name,
          phone: phoneDigits,
          email: customer.email,
          notes: customer.notes,
          date,
          ground,
          session: slot.session,
          startTime: slot.startTime,
          hours: slot.hours,
          paymentChoice,
          captchaToken: captcha?.token,
          captchaAnswer: answer,
          website: honeypot,
        }),
      })
      created = await res.json()
      if (!created.ok) throw new Error(created.error || 'Could not create the booking')

      const { booking, order, razorpay: gateway, paymentMethod, razorpayMeUrl, paymentLinkAutoFilled, lockMinutes } = created
      if (gateway?.configured && order?.id) {
        const payment = await openRazorpayCheckout({
          key: gateway.keyId,
          order_id: order.id,
          amount: order.amount,
          currency: order.currency || 'INR',
          name: settings.businessName,
          description: `${groundLabel(ground)} · ${quote.dateLabel} · ${quote.startTime}–${quote.endTime}`,
          prefill: { name: customer.name, email: customer.email, contact: `+91${phoneDigits}` },
          notes: { bookingCode: booking.bookingCode },
          theme: { color: '#0c3823' },
        })
        const verify = await fetch('/api/booking/verify', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            bookingCode: booking.bookingCode,
            phone: phoneDigits,
            razorpay_payment_id: payment.razorpay_payment_id,
            razorpay_order_id: payment.razorpay_order_id,
            razorpay_signature: payment.razorpay_signature,
          }),
        })
        const verified = await verify.json()
        if (!verified.ok) throw new Error(verified.error || 'Payment could not be verified')
        router.push(`/confirmation?code=${booking.bookingCode}&phone=${phoneDigits}`)
      } else if (paymentMethod === 'razorpay_me' && razorpayMeUrl) {
        setPendingPay({
          bookingCode: booking.bookingCode,
          phone: phoneDigits,
          amountDueNow: created.quote?.amountDueNow ?? quote.amountDueNow,
          paymentMode: created.quote?.paymentMode ?? quote.paymentMode,
          razorpayMeUrl,
          paymentLinkAutoFilled: Boolean(paymentLinkAutoFilled),
          lockMinutes,
        })
      } else {
        const verify = await fetch('/api/booking/verify', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ bookingCode: booking.bookingCode, phone: phoneDigits }),
        })
        const verified = await verify.json()
        if (!verified.ok) throw new Error(verified.error || 'Could not confirm the booking')
        router.push(`/confirmation?code=${booking.bookingCode}&phone=${phoneDigits}`)
      }
    } catch (e) {
      const message = e.message || 'Payment failed'
      if (created?.booking?.bookingCode) {
        fetch('/api/booking/verify', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            bookingCode: created.booking.bookingCode,
            phone: customer.phone.replace(/\D/g, '').slice(-10),
            reason: message,
          }),
        }).catch(() => {})
      }
      setError(message === 'cancelled' ? 'Payment was cancelled. Your slot hold will expire automatically.' : message)
      setAnswer('')
      loadCaptcha()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-paper py-10 sm:py-12">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        <p className="eyebrow">{settings.shortName || 'BPCG'} Booking Desk</p>
        <h1 className="section-heading mt-1.5">{t('book.title')}</h1>

        <div className="card mt-6 p-4 sm:p-7">
          <Stepper step={step} onJump={setStep} />

          {step === 1 ? (
            <div className="mt-6 space-y-4">
              <DateStrip value={date} onChange={setDate} />
              {date ? (
                <p className="inline-flex rounded-full border border-line bg-paper px-3.5 py-1 text-[12px] font-semibold text-slate-700">
                  {dayOfWeek(date) === 0 || dayOfWeek(date) === 6
                    ? 'Weekend morning rates apply (Sat & Sun) · Night rate same all days'
                    : 'Weekday morning rates apply (Mon–Fri) · Night rate same all days'}
                </p>
              ) : null}
            </div>
          ) : null}

          {step === 2 ? (
            <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
              {(settings.grounds ?? []).map((g) => {
                const rate = pricing?.[g.key] ?? {}
                const active = ground === g.key
                const isWeekendDate = date ? dayOfWeek(date) === 0 || dayOfWeek(date) === 6 : false
                const morningPrice = isWeekendDate ? rate.weekendMorning : rate.weekdayMorning
                const blockHrs = Number(rate.blockHours ?? settings.morningBlockHours ?? 3)
                const night3Hr = Number(rate.nightPerHour || 0) * 3
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => setGround(g.key)}
                    className={`rounded-2xl border p-5 text-left transition ${
                      active
                        ? 'border-brand-800 bg-brand-50/70 ring-1 ring-brand-800'
                        : 'border-line bg-white hover:border-brand-400'
                    }`}
                  >
                    <span className="font-stadium block text-[2.1rem] leading-none text-brand-900 tabular">
                      {g.size}
                    </span>
                    <span className="mt-2 block text-[16px] font-bold text-slate-950">{g.label}</span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-slate-600">{g.note}</span>
                    <div className="mt-3 space-y-1 border-t border-line pt-3 text-[13px] tabular">
                      <p className="font-semibold text-brand-900">
                        {money(morningPrice)}{' '}
                        <span className="font-normal text-slate-500">
                          {isWeekendDate ? `weekend morning (${blockHrs} hrs)` : `weekday morning (${blockHrs} hrs)`}
                        </span>
                      </p>
                      <p className="font-semibold text-slate-800">
                        {money(rate.nightPerHour)}/hr{' '}
                        <span className="font-normal text-slate-500">
                          night ({money(night3Hr)} for 3 hrs)
                        </span>
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          ) : null}

          {step === 3 ? (
            <div className="mt-6">
              <SlotList
                availability={sessionSlots}
                loading={slotsLoading}
                selected={slot}
                session={session}
                open24={isFull24Hours(settings.morningWindow, settings.nightWindow)}
                morningWindow={settings.morningWindow}
                nightWindow={settings.nightWindow}
                onNextDay={
                  date && (!maxDate || addDays(date, 1) <= maxDate)
                    ? () => {
                        pendingStartRef.current = { session: 'night', startTime: '00:00' }
                        setSession('night')
                        setSlot(null)
                        setQuote(null)
                        setDate(addDays(date, 1))
                        setError('')
                      }
                    : undefined
                }
                onSession={(key) => {
                  setSession(key)
                  setSlot(null)
                  setQuote(null)
                }}
                onSelect={(next) => {
                  setSlot(next)
                  setError('')
                }}
              />
            </div>
          ) : null}

          {step === 4 && pendingPay ? (
            <div className="mt-6 space-y-4">
              <RazorpayMeBox
                bookingCode={pendingPay.bookingCode}
                phone={pendingPay.phone}
                amountDueNow={pendingPay.amountDueNow}
                paymentMode={pendingPay.paymentMode}
                razorpayMeUrl={pendingPay.razorpayMeUrl}
                autoFilled={pendingPay.paymentLinkAutoFilled}
                lockMinutes={pendingPay.lockMinutes}
                onSubmitted={() => {
                  router.push(`/confirmation?code=${pendingPay.bookingCode}&phone=${pendingPay.phone}`)
                }}
                onCancelled={() => {
                  setPendingPay(null)
                  setAnswer('')
                  loadCaptcha()
                  setError('Payment was cancelled and the slot hold has been released.')
                }}
              />
            </div>
          ) : step === 4 ? (
            <form onSubmit={pay} className="mt-6 space-y-5">
              {settings.payment?.onlineEnabled && quote?.canChoosePaymentPlan ? (
                <div className="space-y-2.5">
                  <p className="eyebrow">{t('book.paymentOption')}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setPaymentChoice('advance')}
                      aria-pressed={paymentChoice === 'advance'}
                      className={`rounded-2xl border p-4 text-left transition ${
                        paymentChoice === 'advance'
                          ? 'border-brand-800 bg-brand-50/75 ring-1 ring-brand-800'
                          : 'border-line bg-white hover:border-brand-400'
                      }`}
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="text-[14.5px] font-bold text-slate-950">{t('book.payBookingAmount')}</span>
                        <span className="font-stadium text-[1.45rem] leading-none text-brand-900 tabular">
                          {money(quote.advanceAmount)}
                        </span>
                      </span>
                      <span className="mt-1.5 block text-[12.5px] leading-snug text-slate-600 tabular">
                        {t('book.payBookingAmountHint', {
                          amount: money(quote.advanceAmount),
                          balance: money(quote.fullAmount - quote.advanceAmount),
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentChoice('full')}
                      aria-pressed={paymentChoice === 'full'}
                      className={`rounded-2xl border p-4 text-left transition ${
                        paymentChoice === 'full'
                          ? 'border-brand-800 bg-brand-50/75 ring-1 ring-brand-800'
                          : 'border-line bg-white hover:border-brand-400'
                      }`}
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="text-[14.5px] font-bold text-slate-950">{t('book.payFullAmount')}</span>
                        <span className="font-stadium text-[1.45rem] leading-none text-brand-900 tabular">
                          {money(quote.fullAmount)}
                        </span>
                      </span>
                      <span className="mt-1.5 block text-[12.5px] leading-snug text-slate-600">
                        {t('book.payFullAmountHint')}
                      </span>
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="rounded-xl border border-line bg-paper p-5">
                <h2 className="eyebrow">{t('book.summary')}</h2>
                <dl className="mt-3 space-y-2 text-[14px]">
                  <Row label={t('section.grounds')} value={groundLabel(ground)} />
                  <Row label={t('book.step1')} value={quote?.dateLabel ?? date} />
                  <Row
                    label={t('book.step3')}
                    value={`${quote?.startTime}–${quote?.endTime} · ${quote?.hours} ${t('book.hours')}`}
                  />
                  <Row label={t('book.rate')} value={`${money(quote?.ratePerUnit)} · ${quote?.rateLabel ?? ''}`} />
                  {quote?.specialApplied ? (
                    <Row label={t('pricing.special')} value={quote?.specialLabel ?? 'Applied'} />
                  ) : null}
                  <div className="my-2.5 border-t border-dashed border-line-strong" />
                  <Row label={t('book.total')} value={money(quote?.total)} strong />
                  <Row label={quote?.dueLabel ?? t('book.payNow')} value={money(quote?.amountDueNow)} strong />
                  {quote?.balance > 0 ? <Row label={t('book.balance')} value={money(quote.balance)} /> : null}
                </dl>
                {!settings.payment?.onlineEnabled ? (
                  <p className="mt-3 text-[12.5px] font-semibold text-amber-800">
                    Online payment is switched off — your booking will be recorded and you can pay at the ground.
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="bk-name" className="mb-1.5 block">
                    {t('book.name')} *
                  </label>
                  <input
                    id="bk-name"
                    required
                    value={customer.name}
                    onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="bk-phone" className="mb-1.5 block">
                    {t('book.phone')} *
                  </label>
                  <input
                    id="bk-phone"
                    required
                    inputMode="numeric"
                    autoComplete="tel"
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    value={customer.phone}
                    onChange={(e) => setCustomer({ ...customer, phone: e.target.value.replace(/[^\d]/g, '') })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="bk-email" className="mb-1.5 block">
                    {t('book.email')}
                  </label>
                  <input
                    id="bk-email"
                    type="email"
                    autoComplete="email"
                    value={customer.email}
                    onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="bk-notes" className="mb-1.5 block">
                    {t('book.notes')}
                  </label>
                  <textarea
                    id="bk-notes"
                    rows={2}
                    value={customer.notes}
                    onChange={(e) => setCustomer({ ...customer, notes: e.target.value })}
                  />
                </div>
              </div>

              {/* honeypot: humans never see or fill this */}
              <input
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }}
              />

              <div>
                <label htmlFor="bk-cap" className="mb-1.5 block">
                  {t('captcha.question')} *
                </label>
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-line bg-paper px-3.5 font-mono text-[14px] font-bold text-slate-800">
                    {captcha?.question ?? '…'}
                  </span>
                  <input
                    id="bk-cap"
                    required
                    inputMode="numeric"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    className="flex-1"
                  />
                  <button
                    type="button"
                    aria-label="Reload spam check"
                    className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-lg border border-line-strong bg-white text-slate-600 transition hover:border-brand-600 hover:text-brand-900"
                    onClick={loadCaptcha}
                  >
                    <RefreshIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {error ? <p className="field-error">{error}</p> : null}

              <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy || !quote}>
                {busy
                  ? t('book.processing')
                  : settings.payment?.onlineEnabled
                    ? `${t('book.confirm')} · ${money(quote?.amountDueNow)}`
                    : t('book.offlineConfirm')}
              </button>
              <p className="flex items-center justify-center gap-1.5 text-center text-[12px] text-slate-500">
                <LockIcon className="h-3.5 w-3.5 shrink-0 text-brand-700" />
                <span>
                  {t('book.saveId')} Slot is held for {settings.slotLockMinutes ?? 10} minutes during payment.
                </span>
              </p>
            </form>
          ) : null}

          <div className="mt-6 flex items-center gap-2.5 border-t border-line pt-5">
            {step > 1 && !pendingPay ? (
              <button type="button" className="btn btn-outline" onClick={() => setStep(step - 1)}>
                <ArrowLeftIcon className="h-4 w-4" />
                {t('book.back')}
              </button>
            ) : null}
            {step < 4 ? (
              <button
                type="button"
                className="btn btn-primary ml-auto px-6"
                disabled={!canNext}
                onClick={() => setStep(step + 1)}
              >
                {t('book.next')}
                <ArrowRightIcon className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-8">
          <PricingTable compact />
        </div>
        <details className="card mt-4 p-5 text-[14px]">
          <summary className="cursor-pointer font-semibold text-slate-900">{t('policy.title')}</summary>
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-slate-600">{settings.cancellationPolicy}</p>
        </details>
      </div>
    </div>
  )
}

function Row({ label, value, strong }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd
        className={`min-w-0 break-words text-right tabular ${
          strong ? 'font-stadium text-[1.2rem] leading-none text-brand-900' : 'font-semibold text-slate-900'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}
