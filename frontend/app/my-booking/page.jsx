'use client'

import { useState } from 'react'
import Link from 'next/link'
import BookingCard from '@/components/BookingCard'
import { useApp } from '@/components/AppProvider'

export default function MyBookingPage() {
  const { t, settings } = useApp()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [bookings, setBookings] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function search(withCode) {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/booking/status', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone, bookingCode: withCode ? code.trim().toUpperCase() : '' }),
      })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error)
      setBookings(data.bookings ?? [])
      if (!data.bookings?.length) setError(t('check.none'))
    } catch (e) {
      setError(e.message)
      setBookings(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-paper py-10 sm:py-14">
      <div className="mx-auto w-full max-w-2xl px-4 sm:px-6">
        <p className="eyebrow">{settings.shortName || 'BPCG'} Lookup</p>
        <h1 className="section-heading mt-1.5">{t('check.title')}</h1>
        <p className="mt-2 text-[14.5px] text-slate-600">{t('check.subtitle')}</p>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            search(true)
          }}
          className="card mt-6 space-y-4 p-5 sm:p-6"
        >
          <div>
            <label htmlFor="q-phone" className="mb-1.5 block">
              {t('book.phone')} *
            </label>
            <input
              id="q-phone"
              required
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              placeholder="10-digit mobile number"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, ''))}
            />
          </div>
          <div>
            <label htmlFor="q-code" className="mb-1.5 block">
              {t('check.bookingId')}
            </label>
            <input
              id="q-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="BPCG26101ABCD"
              className="font-mono uppercase"
            />
          </div>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button type="submit" className="btn btn-primary flex-1" disabled={busy || phone.length < 10}>
              {busy ? 'Searching…' : t('check.find')}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy || phone.length < 10}
              onClick={() => search(false)}
            >
              {t('check.listOnly')}
            </button>
          </div>
        </form>

        {error ? <p className="field-error mt-3">{error}</p> : null}

        {bookings?.length ? (
          <div className="mt-6 space-y-4">
            {bookings.map((booking) => (
              <BookingCard key={booking.bookingCode} booking={booking} phone={phone} onChanged={() => search(true)} />
            ))}
          </div>
        ) : null}

        {bookings?.length ? (
          <details className="card mt-4 p-5 text-[14px]">
            <summary className="cursor-pointer font-semibold text-slate-900">{t('policy.title')}</summary>
            <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600">{settings.cancellationPolicy}</p>
          </details>
        ) : null}

        <p className="mt-7 text-center text-[13.5px]">
          <Link href="/book" className="font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-600">
            {t('book.another')}
          </Link>
        </p>
      </div>
    </div>
  )
}
