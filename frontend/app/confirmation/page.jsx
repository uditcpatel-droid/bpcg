'use client'

import { useCallback, useEffect, useState, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import BookingCard from '@/components/BookingCard'
import { useApp } from '@/components/AppProvider'
import { CheckCircleIcon, ClockIcon, WhatsAppIcon, XCircleIcon } from '@/components/Icons'

function ConfirmationInner() {
  const params = useSearchParams()
  const { t, settings } = useApp()
  const code = (params.get('code') ?? '').toUpperCase()
  const phone = params.get('phone') ?? ''
  const [booking, setBooking] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    if (!code || !phone) return
    fetch('/api/booking/status', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone, bookingCode: code }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (!data.ok) throw new Error(data.error)
        setBooking(data.booking)
      })
      .catch((e) => setError(e.message))
  }, [code, phone])

  useEffect(load, [load])

  const isPending = booking?.status === 'pending'
  const isCancelled = booking?.status === 'cancelled' || booking?.status === 'failed'

  return (
    <div className="bg-paper py-10 sm:py-14">
      <div className="mx-auto w-full max-w-2xl px-4 sm:px-6">
        <div className="mb-7 text-center">
          <span
            className={`mx-auto grid h-14 w-14 place-items-center rounded-full border ${
              isCancelled
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : isPending
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-brand-200 bg-brand-50 text-brand-800'
            }`}
          >
            {isCancelled ? (
              <XCircleIcon className="h-7 w-7" />
            ) : isPending ? (
              <ClockIcon className="h-7 w-7" />
            ) : (
              <CheckCircleIcon className="h-7 w-7" />
            )}
          </span>
          <h1 className="section-heading mt-4">
            {isCancelled
              ? t(`status.${booking.status}`)
              : isPending
                ? t('book.pendingVerification')
                : t('book.success')}
          </h1>
          <p className="mt-2 text-[14px] text-slate-600">
            {code ? (
              <>
                {t('book.bookingId')}:{' '}
                <span className="font-mono font-bold text-brand-900">{code}</span>
              </>
            ) : null}
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] text-slate-500">
            {isPending ? t('book.pendingVerificationHint') : t('book.saveId')}
          </p>
        </div>

        {error ? (
          <p className="card border-rose-200 bg-rose-50 p-4 text-[13.5px] font-semibold text-rose-800">
            {error}{' '}
            <button type="button" className="underline" onClick={load}>
              {t('common.retry')}
            </button>
          </p>
        ) : booking ? (
          <BookingCard booking={booking} phone={phone} onChanged={load} />
        ) : (
          <p className="py-10 text-center text-[14px] font-medium text-slate-500">{t('common.loading')}</p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link href="/my-booking" className="btn btn-outline">
            {t('check.title')}
          </Link>
          <Link href="/book" className="btn btn-primary">
            {t('book.another')}
          </Link>
          <a
            href={`https://wa.me/${String(settings.whatsappNumber || settings.phones?.[0] || '').replace(/\D/g, '')}`}
            className="btn btn-ghost"
            target="_blank"
            rel="noreferrer"
          >
            <WhatsAppIcon className="h-4 w-4 text-[#1f9d55]" />
            {t('nav.whatsapp')}
          </a>
        </div>
      </div>
    </div>
  )
}

export default function ConfirmationPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-[14px] font-medium text-slate-500">Loading…</p>}>
      <ConfirmationInner />
    </Suspense>
  )
}
