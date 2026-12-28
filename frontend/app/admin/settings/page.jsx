'use client'

import { useCallback, useEffect, useState } from 'react'
import { adminGet, adminSend } from '@/lib/adminClient'
import { isFull24Hours, windowCoverageHours } from '@/lib/time'
import { Field, Panel, SaveState, Toggle } from '@/components/AdminBits'

export default function AdminSettings() {
  const [payment, setPayment] = useState(null)
  const [owner, setOwner] = useState(null)
  const [customerNotify, setCustomerNotify] = useState(null)
  const [timing, setTiming] = useState(null)
  const [gateway, setGateway] = useState(null)
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    Promise.all([adminGet('/api/admin/settings'), adminGet('/api/public/config')])
      .then(([settings, publicConfig]) => {
        const s = settings.settings
        setPayment(s.payment)
        setOwner({ ...s.owner })
        setCustomerNotify(s.customerNotify)
        setTiming({
          morningWindow: s.morningWindow,
          nightWindow: s.nightWindow,
          morningBlockHours: s.morningBlockHours,
          reminderHoursBefore: s.reminderHoursBefore,
          slotLockMinutes: s.slotLockMinutes,
          maxAdvanceDays: s.maxAdvanceDays,
        })
        setGateway(publicConfig.razorpay)
      })
      .catch((e) => setError(e.message))
  }, [])

  useEffect(load, [load])

  async function save() {
    setState('saving')
    setError('')
    try {
      await adminSend('/api/admin/settings', 'PATCH', { payment, owner, customerNotify, windows: timing })
      setState('saved')
    } catch (e) {
      setState('error')
      setError(e.message)
    }
  }

  if (!payment || !owner || !timing) return <p className="text-sm font-bold text-slate-500">{error || 'Loading settings…'}</p>

  return (
    <div className="space-y-4">
      <Panel
        title="Payment settings"
        hint="Decide whether customers pay the full amount or only an advance while booking."
        actions={
          <>
            <button type="button" className="compact bg-brand-800 text-white hover:bg-brand-900" onClick={save}>
              Save settings
            </button>
            <SaveState state={state} error={error} />
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Toggle
            label="Online payment (Razorpay)"
            hint={
              gateway?.configured
                ? `Live API keys loaded (${gateway.keyId})`
                : payment.razorpayMeUrl
                  ? `Using Razorpay.me link (${payment.razorpayMeUrl})`
                  : 'Not configured — bookings confirm in test mode'
            }
            checked={payment.onlineEnabled}
            onChange={(on) => setPayment({ ...payment, onlineEnabled: on })}
          />
          <Toggle
            label="Allow cash / offline bookings"
            hint="Admin can still record walk-in payments"
            checked={payment.allowCashBooking}
            onChange={(on) => setPayment({ ...payment, allowCashBooking: on })}
          />
          <Field
            label="Razorpay.me / Payment Page link"
            hint="Used when Razorpay API keys are not set. Note: razorpay.me/@handle shows ₹0 (customer enters amount); pages.razorpay.com links auto-fill the amount."
          >
            <input
              type="url"
              placeholder="https://pages.razorpay.com/pl_.../view or https://razorpay.me/@..."
              value={payment.razorpayMeUrl ?? ''}
              onChange={(e) => setPayment({ ...payment, razorpayMeUrl: e.target.value })}
            />
          </Field>
          <Field
            label="Fixed advance payment link (optional)"
            hint="Paste a fixed ₹1,000 Razorpay Payment Link / Page URL if you are not using API keys."
          >
            <input
              type="url"
              placeholder="https://rzp.io/l/... or https://pages.razorpay.com/pl_.../view"
              value={payment.advancePaymentUrl ?? ''}
              onChange={(e) => setPayment({ ...payment, advancePaymentUrl: e.target.value })}
            />
          </Field>
          <Field label="Amount to collect online">
            <select value={payment.mode} onChange={(e) => setPayment({ ...payment, mode: e.target.value })}>
              <option value="full">Full amount only</option>
              <option value="advance">Advance / Booking amount (default ₹1,000)</option>
            </select>
          </Field>
          {payment.mode === 'advance' ? (
            <>
              <Field label="Advance type">
                <select value={payment.advanceType} onChange={(e) => setPayment({ ...payment, advanceType: e.target.value })}>
                  <option value="fixed">Fixed ₹ amount</option>
                  <option value="percent">Percentage of total</option>
                </select>
              </Field>
              <Field label={payment.advanceType === 'percent' ? 'Advance %' : 'Booking amount (₹)'} hint="balance is collected at the ground">
                <input
                  type="number"
                  value={payment.advanceValue}
                  onChange={(e) => setPayment({ ...payment, advanceValue: Number(e.target.value) })}
                />
              </Field>
              <Toggle
                label="Let customer choose Advance or Full"
                hint="Shows both ₹1,000 booking amount and Full Payment options at checkout"
                checked={payment.allowCustomerChoice !== false}
                onChange={(on) => setPayment({ ...payment, allowCustomerChoice: on })}
              />
            </>
          ) : null}
        </div>
      </Panel>

      <Panel title="Owner alerts" hint="Where booking, payment-failure and cancellation alerts are sent. Telegram is free.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Owner WhatsApp number" hint="needs WHATSAPP_ACCESS_TOKEN in .env to actually send">
            <input value={owner.whatsappNumber ?? ''} onChange={(e) => setOwner({ ...owner, whatsappNumber: e.target.value })} />
          </Field>
          <Field label="Owner email" hint="needs RESEND_API_KEY">
            <input value={owner.email ?? ''} onChange={(e) => setOwner({ ...owner, email: e.target.value })} />
          </Field>
          <Field label="Owner Telegram chat id" hint="free: message @userinfobot, paste the number">
            <input value={owner.telegramChatId ?? ''} onChange={(e) => setOwner({ ...owner, telegramChatId: e.target.value })} />
          </Field>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ['booking', 'New booking confirmed'],
              ['paymentFailed', 'Payment failed'],
              ['cancellation', 'Cancellation requested'],
            ]
          ).map(([key, label]) => (
            <Toggle
              key={key}
              label={label}
              checked={owner.notifyOn?.[key] !== false}
              onChange={(on) => setOwner({ ...owner, notifyOn: { ...owner.notifyOn, [key]: on } })}
            />
          ))}
        </div>
      </Panel>

      <Panel
        title="Ground open hours (24-hour supported)"
        hint="Manage morning and night session timings. Click Save settings above after changing."
        actions={
          <>
            <span
              className={`chip ${
                isFull24Hours(timing.morningWindow, timing.nightWindow)
                  ? 'bg-brand-100 text-brand-900'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isFull24Hours(timing.morningWindow, timing.nightWindow)
                ? 'Open 24 hrs / day'
                : `${windowCoverageHours(timing.morningWindow, timing.nightWindow)} hrs / day`}
            </span>
            <button
              type="button"
              className="compact border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
              onClick={() =>
                setTiming({
                  ...timing,
                  morningWindow: { start: '06:00', end: '18:00' },
                  nightWindow: { start: '18:00', end: '06:00' },
                })
              }
            >
              Set 24 hours
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="Morning start" hint="HH:MM (24h)">
            <input
              value={timing.morningWindow?.start ?? '06:00'}
              onChange={(e) => setTiming({ ...timing, morningWindow: { ...timing.morningWindow, start: e.target.value } })}
            />
          </Field>
          <Field label="Morning end" hint="HH:MM (24h)">
            <input
              value={timing.morningWindow?.end ?? '18:00'}
              onChange={(e) => setTiming({ ...timing, morningWindow: { ...timing.morningWindow, end: e.target.value } })}
            />
          </Field>
          <Field label="Night start" hint="HH:MM (24h)">
            <input
              value={timing.nightWindow?.start ?? '18:00'}
              onChange={(e) => setTiming({ ...timing, nightWindow: { ...timing.nightWindow, start: e.target.value } })}
            />
          </Field>
          <Field label="Night end" hint="06:00 = overnight 24h">
            <input
              value={timing.nightWindow?.end ?? '06:00'}
              onChange={(e) => setTiming({ ...timing, nightWindow: { ...timing.nightWindow, end: e.target.value } })}
            />
          </Field>
        </div>
      </Panel>

      <Panel title="Customer messages & booking rules" hint="Customer WhatsApp/SMS need Twilio or WhatsApp API keys; email works with RESEND_API_KEY.">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Toggle
            label="Send customer WhatsApp"
            checked={customerNotify.whatsapp}
            onChange={(on) => setCustomerNotify({ ...customerNotify, whatsapp: on })}
          />
          <Toggle
            label="Send customer email"
            hint="only when the customer provides an email"
            checked={customerNotify.email}
            onChange={(on) => setCustomerNotify({ ...customerNotify, email: on })}
          />
          <Toggle
            label="Send customer SMS"
            checked={customerNotify.sms}
            onChange={(on) => setCustomerNotify({ ...customerNotify, sms: on })}
          />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Slot reminder (hours before)" hint="cron sends it 3 hrs before the slot, 0 disables">
            <input
              type="number"
              min="0"
              max="48"
              value={timing.reminderHoursBefore ?? 3}
              onChange={(e) => setTiming({ ...timing, reminderHoursBefore: Number(e.target.value) })}
            />
          </Field>
          <Field label="Slot hold during payment (minutes)">
            <input
              type="number"
              min="2"
              max="60"
              value={timing.slotLockMinutes ?? 10}
              onChange={(e) => setTiming({ ...timing, slotLockMinutes: Number(e.target.value) })}
            />
          </Field>
          <Field label="How far ahead can customers book (days)">
            <input
              type="number"
              min="1"
              max="365"
              value={timing.maxAdvanceDays ?? 60}
              onChange={(e) => setTiming({ ...timing, maxAdvanceDays: Number(e.target.value) })}
            />
          </Field>
        </div>
      </Panel>
    </div>
  )
}
