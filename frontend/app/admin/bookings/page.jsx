'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminFetch, adminGet, adminSend } from '@/lib/adminClient'
import { isWeekend, todayIST } from '@/lib/time'
import { EmptyState, Field, Panel, SaveState } from '@/components/AdminBits'
import StatusBadge from '@/components/StatusBadge'

const INR = (value) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`
const STATUSES = ['pending', 'confirmed', 'cancel_requested', 'cancelled', 'completed', 'failed']
const PAY_STATUSES = ['pending', 'paid', 'partial', 'unpaid', 'failed', 'refunded']

const EMPTY_MANUAL = {
  name: '',
  phone: '',
  email: '',
  notes: '',
  date: '',
  ground: 'big',
  session: 'morning',
  startTime: '07:00',
  hours: 3,
  paymentMode: 'cash',
  paidAmount: '',
  amountOverride: '',
  status: 'confirmed',
  source: 'walk_in',
  remarks: '',
  notify: true,
}

function RowEditor({ booking, onSaved, onDeleted, onClose }) {
  const [draft, setDraft] = useState({
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    amountPaid: booking.amountPaid,
    totalAmount: booking.totalAmount,
    remarks: booking.remarks ?? '',
    cancelReason: booking.cancelReason ?? '',
    customer: { name: booking.customer?.name ?? '', phone: booking.customer?.phone ?? '', email: booking.customer?.email ?? '' },
  })
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function save(extra = {}) {
    setState('saving')
    setError('')
    try {
      await adminSend('/api/admin/bookings', 'PATCH', { id: booking.id, ...draft, ...extra })
      setState('saved')
      onSaved()
      onClose()
    } catch (e) {
      setState('error')
      setError(e.message)
    }
  }

  async function remove() {
    setDeleting(true)
    setError('')
    try {
      await adminFetch(`/api/admin/bookings?id=${encodeURIComponent(booking.id)}`, { method: 'DELETE' })
      onDeleted?.(booking.id)
      onClose()
    } catch (e) {
      setState('error')
      setError(e.message)
      setConfirmDelete(false)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 border-t border-brand-200 bg-brand-50/60 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-4">
      <Field label="Booking status">
        <select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Payment status">
        <select value={draft.paymentStatus} onChange={(e) => setDraft({ ...draft, paymentStatus: e.target.value })}>
          {PAY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Total amount">
        <input type="number" value={draft.totalAmount} onChange={(e) => setDraft({ ...draft, totalAmount: Number(e.target.value) })} />
      </Field>
      <Field label="Amount paid">
        <input type="number" value={draft.amountPaid} onChange={(e) => setDraft({ ...draft, amountPaid: Number(e.target.value) })} />
      </Field>
      <Field label="Customer name" className="sm:col-span-2">
        <input value={draft.customer.name} onChange={(e) => setDraft({ ...draft, customer: { ...draft.customer, name: e.target.value } })} />
      </Field>
      <Field label="Phone">
        <input
          inputMode="numeric"
          value={draft.customer.phone}
          onChange={(e) => setDraft({ ...draft, customer: { ...draft.customer, phone: e.target.value.replace(/\D/g, '') } })}
        />
      </Field>
      <Field label="Email">
        <input value={draft.customer.email} onChange={(e) => setDraft({ ...draft, customer: { ...draft.customer, email: e.target.value } })} />
      </Field>
      <Field label="Remarks" className="sm:col-span-2">
        <input value={draft.remarks} onChange={(e) => setDraft({ ...draft, remarks: e.target.value })} />
      </Field>
      <Field label="Cancellation reason" className="sm:col-span-2">
        <input value={draft.cancelReason} onChange={(e) => setDraft({ ...draft, cancelReason: e.target.value })} />
      </Field>
      {booking.paymentId ? (
        <p className="text-xs font-bold text-brand-800 sm:col-span-2 lg:col-span-4">
          Payment reference: <span className="font-mono">{booking.paymentId}</span>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => save()}>
          Save changes
        </button>
        {booking.status === 'pending' || booking.paymentStatus === 'pending' ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              const paid = Math.min(booking.amountDueNow || draft.totalAmount, draft.totalAmount)
              save({
                amountPaid: paid,
                paymentStatus: paid < draft.totalAmount ? 'partial' : 'paid',
                status: 'confirmed',
                notify: true,
              })
            }}
          >
            Confirm Razorpay.me payment ({INR(booking.amountDueNow || draft.totalAmount)})
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => save({ amountPaid: draft.totalAmount, paymentStatus: 'paid', status: 'confirmed' })}
        >
          Mark full cash payment
        </button>
        {booking.status === 'cancel_requested' ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => save({ status: 'cancelled' })}>
            Approve cancellation
          </button>
        ) : null}
        <SaveState state={state} error={error} />
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {confirmDelete ? (
            <>
              <button
                type="button"
                className="compact bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
                disabled={deleting}
                onClick={remove}
              >
                {deleting ? 'Deleting…' : 'Confirm delete'}
              </button>
              <button
                type="button"
                className="compact border border-line bg-white text-slate-700 hover:bg-slate-50"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              className="compact border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
              onClick={() => setConfirmDelete(true)}
            >
              Delete booking
            </button>
          )}
          <button type="button" className="compact border border-line bg-white text-slate-700 hover:bg-slate-50" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

function computeAutoQuote(pricing, specials, form) {
  if (!pricing || !form.date || !/^\d{4}-\d{2}-\d{2}$/.test(form.date)) return null
  const groundRate = pricing[form.ground]
  if (!groundRate) return null

  const dateSpecials = (specials ?? []).filter((s) => s.date === form.date)
  const special =
    dateSpecials.find((s) => s.ground === form.ground) ??
    dateSpecials.find((s) => s.ground === 'both') ??
    null

  const hours = Math.max(0, Number(form.hours) || 0)
  const blockHours = Number(groundRate.blockHours || 3)

  if (form.session === 'morning') {
    const weekend = isWeekend(form.date)
    const base = Number(weekend ? groundRate.weekendMorning : groundRate.weekdayMorning) || 0
    const ratePerUnit = special?.morning != null ? Number(special.morning) : base
    const total = Math.round(ratePerUnit * (hours / blockHours))
    const label = special?.morning != null
      ? `Special date (${special.label || 'override'}) · ${INR(ratePerUnit)} / ${blockHours} hrs`
      : `${weekend ? 'Weekend' : 'Weekday'} morning · ${INR(ratePerUnit)} / ${blockHours} hrs`
    return { total, label, blockHours, specialApplied: special?.morning != null }
  }

  const base = Number(groundRate.nightPerHour) || 0
  const ratePerUnit = special?.nightPerHour != null ? Number(special.nightPerHour) : base
  const total = Math.round(ratePerUnit * hours)
  const label = special?.nightPerHour != null
    ? `Special date (${special.label || 'override'}) · ${INR(ratePerUnit)}/hr`
    : `Night rate · ${INR(ratePerUnit)}/hr`
  return { total, label, blockHours: null, specialApplied: special?.nightPerHour != null }
}

function ManualBooking({ onCreated }) {
  const [form, setForm] = useState({ ...EMPTY_MANUAL, date: todayIST() })
  const [pricing, setPricing] = useState(null)
  const [specials, setSpecials] = useState([])
  const [pricingError, setPricingError] = useState('')
  const [totalEdited, setTotalEdited] = useState(false)
  const [paidEdited, setPaidEdited] = useState(false)
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')
  const [canOverride, setCanOverride] = useState(false)

  useEffect(() => {
    let active = true
    adminGet('/api/admin/pricing')
      .then((data) => {
        if (!active) return
        setPricing(data.pricing)
        setSpecials(data.specials ?? [])
        setPricingError('')
      })
      .catch((e) => {
        if (!active) return
        setPricingError(e.message || 'Could not load pricing rates')
      })
    return () => {
      active = false
    }
  }, [])

  const autoQuote = useMemo(
    () => computeAutoQuote(pricing, specials, form),
    [pricing, specials, form.date, form.ground, form.session, form.hours],
  )

  const autoTotal = form.paymentMode === 'free' ? 0 : autoQuote?.total ?? null
  const totalValue = totalEdited ? form.amountOverride : autoTotal !== null ? String(autoTotal) : form.amountOverride
  const effectiveTotal = totalValue !== '' && Number.isFinite(Number(totalValue)) ? Math.max(0, Number(totalValue)) : null
  const autoPaid =
    form.paymentMode === 'free' || form.paymentMode === 'online'
      ? 0
      : effectiveTotal
  const paidValue = paidEdited ? form.paidAmount : autoPaid !== null ? String(autoPaid) : form.paidAmount

  const set = (key) => (event) => {
    const value = event?.target ? event.target.value : event
    if (key === 'session') {
      const nextStart =
        value === 'night' && form.startTime >= '06:00' && form.startTime < '18:00'
          ? '19:00'
          : value === 'morning' && (form.startTime >= '18:00' || form.startTime < '06:00')
            ? '07:00'
            : form.startTime
      setForm({ ...form, session: value, startTime: nextStart })
      return
    }
    setForm({ ...form, [key]: value })
  }

  async function submit(ignoreConflict = false) {
    setState('saving')
    setError('')
    try {
      const payload = {
        ...form,
        amountOverride: totalEdited ? form.amountOverride : form.paymentMode === 'free' ? '0' : '',
        paidAmount: paidEdited ? form.paidAmount : paidValue,
        ignoreConflict,
      }
      const data = await adminSend('/api/admin/bookings', 'POST', payload)
      setState('saved')
      setCanOverride(false)
      setTotalEdited(false)
      setPaidEdited(false)
      onCreated(data.booking)
      setForm({ ...EMPTY_MANUAL, date: form.date })
    } catch (e) {
      setState('error')
      setError(e.message)
      setCanOverride(Boolean(e.canOverride))
    }
  }

  const totalHint = totalEdited ? (
    <span className="flex flex-wrap items-center gap-1.5">
      <span>
        Edited{autoTotal !== null ? ` · auto: ${INR(autoTotal)}` : ''}
      </span>
      {autoTotal !== null ? (
        <button
          type="button"
          className="font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-900"
          onClick={() => {
            setTotalEdited(false)
            setForm((prev) => ({ ...prev, amountOverride: '' }))
          }}
        >
          Reset to auto
        </button>
      ) : null}
    </span>
  ) : pricingError ? (
    pricingError
  ) : autoQuote ? (
    form.paymentMode === 'free'
      ? `Free booking (normal rate: ${INR(autoQuote.total)})`
      : `Auto: ${autoQuote.label}`
  ) : (
    'Loading rate…'
  )

  const paidHint = paidEdited ? (
    <span className="flex flex-wrap items-center gap-1.5">
      <span>
        Edited{autoPaid !== null ? ` · auto: ${INR(autoPaid)}` : ''}
      </span>
      <button
        type="button"
        className="font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-900"
        onClick={() => {
          setPaidEdited(false)
          setForm((prev) => ({ ...prev, paidAmount: '' }))
        }}
      >
        Reset
      </button>
    </span>
  ) : form.paymentMode === 'online' ? (
    'Auto: ₹0 until paid online'
  ) : form.paymentMode === 'free' ? (
    'Auto: ₹0 (free booking)'
  ) : effectiveTotal !== null ? (
    `Auto: full (${INR(effectiveTotal)}) · editable`
  ) : (
    'leave blank = full'
  )

  return (
    <Panel title="Add manual / offline booking" hint="Walk-in, phone call, or a tournament slot you booked yourself.">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Customer name *">
          <input value={form.name} onChange={set('name')} />
        </Field>
        <Field label="Mobile *">
          <input inputMode="numeric" maxLength={10} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Email">
          <input value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Date *">
          <input type="date" value={form.date} onChange={set('date')} />
        </Field>
        <Field label="Ground *">
          <select value={form.ground} onChange={set('ground')}>
            <option value="big">Big Ground (65m)</option>
            <option value="small">Small Ground (52m)</option>
          </select>
        </Field>
        <Field label="Session *">
          <select value={form.session} onChange={set('session')}>
            <option value="morning">Morning</option>
            <option value="night">Night</option>
          </select>
        </Field>
        <Field label="Start time *" hint="24h HH:MM inside the session window">
          <input value={form.startTime} onChange={set('startTime')} placeholder="07:00" />
        </Field>
        <Field label={form.session === 'morning' ? 'Hours (block)' : 'Hours *'}>
          <input
            type="number"
            min="1"
            max="8"
            value={form.hours}
            onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })}
          />
        </Field>
        <Field label="Payment mode">
          <select value={form.paymentMode} onChange={set('paymentMode')}>
            <option value="cash">Cash</option>
            <option value="offline">Offline / UPI received</option>
            <option value="free">Free (no charge)</option>
            <option value="online">Online link sent later</option>
          </select>
        </Field>
        <Field label="Total amount" hint={totalHint}>
          <input
            type="number"
            min="0"
            value={totalValue}
            onChange={(e) => {
              setTotalEdited(true)
              setForm({ ...form, amountOverride: e.target.value })
            }}
            placeholder="auto-calculated"
          />
        </Field>
        <Field label="Amount paid" hint={paidHint}>
          <input
            type="number"
            min="0"
            value={paidValue}
            onChange={(e) => {
              setPaidEdited(true)
              setForm({ ...form, paidAmount: e.target.value })
            }}
            placeholder="auto = full"
          />
        </Field>
        <Field label="Booking type">
          <select value={form.source} onChange={set('source')}>
            <option value="walk_in">Walk-in</option>
            <option value="phone">Phone booking</option>
          </select>
        </Field>
        <Field label="Status">
          <select value={form.status} onChange={set('status')}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Remarks" className="sm:col-span-2">
          <input value={form.remarks} onChange={set('remarks')} />
        </Field>
        <Field label="Notes from customer" className="sm:col-span-2">
          <input value={form.notes} onChange={set('notes')} />
        </Field>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => submit(false)}>
          Save booking
        </button>
        {canOverride ? (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => submit(true)}>
            Save anyway (override clash)
          </button>
        ) : null}
        <SaveState state={state} error={error} />
      </div>
    </Panel>
  )
}

export default function AdminBookings() {
  const [filters, setFilters] = useState({ from: '', to: '', ground: '', status: '', paymentStatus: '', q: '' })
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)
  const [showManual, setShowManual] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  const load = useCallback(() => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => value && params.set(key, value))
    setLoading(true)
    adminGet(`/api/admin/bookings?${params.toString()}`)
      .then((data) => {
        setRows(data.bookings)
        setError('')
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [filters])

  useEffect(() => {
    const id = setTimeout(load, 250)
    return () => clearTimeout(id)
  }, [load])

  async function deleteRow(id) {
    setDeletingId(id)
    setError('')
    try {
      await adminFetch(`/api/admin/bookings?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      setRows((prev) => prev.filter((row) => row.id !== id))
      if (openId === id) setOpenId(null)
      setConfirmDeleteId(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setDeletingId(null)
    }
  }

  const setFilter = (key) => (event) => setFilters({ ...filters, [key]: event.target.value })

  return (
    <div className="space-y-4">
      <Panel
        title="Bookings"
        hint={`${rows.length} row${rows.length === 1 ? '' : 's'}`}
        actions={
          <>
            <button type="button" className="compact bg-brand-800 text-white hover:bg-brand-900" onClick={() => setShowManual((v) => !v)}>
              {showManual ? 'Hide manual entry' : '+ Manual booking'}
            </button>
            <button type="button" className="compact border border-line bg-white text-slate-700 hover:bg-slate-50" onClick={load}>
              Refresh
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <Field label="From">
            <input type="date" value={filters.from} onChange={setFilter('from')} />
          </Field>
          <Field label="To">
            <input type="date" value={filters.to} onChange={setFilter('to')} />
          </Field>
          <Field label="Ground">
            <select value={filters.ground} onChange={setFilter('ground')}>
              <option value="">All</option>
              <option value="big">Big</option>
              <option value="small">Small</option>
            </select>
          </Field>
          <Field label="Status">
            <select value={filters.status} onChange={setFilter('status')}>
              <option value="">All</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Payment">
            <select value={filters.paymentStatus} onChange={setFilter('paymentStatus')}>
              <option value="">All</option>
              {PAY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Search">
            <input placeholder="name, phone or BPCG…" value={filters.q} onChange={setFilter('q')} />
          </Field>
        </div>
      </Panel>

      {showManual ? (
        <ManualBooking
          onCreated={() => {
            setShowManual(false)
            load()
          }}
        />
      ) : null}

      {error ? <p className="field-error">{error}</p> : null}

      <div className="card overflow-hidden">
        {loading ? (
          <EmptyState>Loading bookings…</EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState>No bookings match these filters.</EmptyState>
        ) : (
          <>
            <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-2 md:gap-3 md:divide-y-0 md:p-3 lg:hidden">
              {rows.map((row) => {
                const isConfirming = confirmDeleteId === row.id
                const isDeleting = deletingId === row.id
                return (
                <div
                  key={row.id}
                  className="space-y-2.5 p-4 md:rounded-xl md:border md:border-line md:bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[13px] font-bold text-brand-900">{row.bookingCode}</p>
                      <p className="text-[12px] text-slate-500">
                        {row.dateLabel} · {row.groundLabel}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge status={row.status} />
                      <StatusBadge status={row.paymentStatus} />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div>
                      <p className="font-semibold text-slate-900 tabular">{row.slotLabel}</p>
                      <p className="text-[12px] text-slate-500">
                        {row.hours} hrs · {row.session}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-slate-900">{row.customer?.name}</p>
                      <a href={`tel:${row.customer?.phone}`} className="text-[12px] text-brand-700 tabular underline underline-offset-2">
                        {row.customer?.phone}
                      </a>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-paper p-2.5 text-center text-[12px]">
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase text-slate-500">Total</p>
                      <p className="font-bold tabular text-slate-950">{INR(row.totalAmount)}</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase text-slate-500">Paid</p>
                      <p className="font-bold tabular text-brand-800">{INR(row.amountPaid)}</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase text-slate-500">Balance</p>
                      <p className="font-bold tabular text-amber-700">{INR(row.balance)}</p>
                    </div>
                  </div>
                  {row.paymentId ? (
                    <p className="break-all font-mono text-[11px] text-slate-500">Ref: {row.paymentId}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm flex-1"
                      onClick={() => setOpenId(openId === row.id ? null : row.id)}
                    >
                      {openId === row.id ? 'Hide editor' : 'Edit booking'}
                    </button>
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
                          disabled={isDeleting}
                          onClick={() => deleteRow(row.id)}
                        >
                          {isDeleting ? 'Deleting…' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        onClick={() => setConfirmDeleteId(row.id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                )
              })}
            </div>

            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[880px] border-collapse text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-line bg-paper text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-600">
                    {['Booking', 'Slot', 'Ground', 'Customer', 'Total', 'Paid', 'Balance', 'Status', 'Actions'].map((head) => (
                      <th key={head} className="px-3.5 py-3">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((row) => {
                    const isConfirming = confirmDeleteId === row.id
                    const isDeleting = deletingId === row.id
                    return (
                    <tr key={row.id} className="align-top transition-colors hover:bg-slate-50/70">
                      <td className="px-3.5 py-3">
                        <p className="font-mono text-[13px] font-bold text-brand-900">{row.bookingCode}</p>
                        <p className="text-[12px] text-slate-500">{row.dateLabel}</p>
                      </td>
                      <td className="px-3.5 py-3">
                        <p className="font-semibold text-slate-900 tabular">{row.slotLabel}</p>
                        <p className="text-[12px] text-slate-500">
                          {row.hours} hrs · {row.session}
                        </p>
                      </td>
                      <td className="px-3.5 py-3 text-[13px] text-slate-700">{row.groundLabel}</td>
                      <td className="px-3.5 py-3">
                        <p className="font-semibold text-slate-900">{row.customer?.name}</p>
                        <a href={`tel:${row.customer?.phone}`} className="text-[12px] text-brand-700 tabular underline underline-offset-2">
                          {row.customer?.phone}
                        </a>
                        {row.source && row.source !== 'web' ? (
                          <p className="text-[11px] uppercase tracking-wide text-slate-400">{row.source}</p>
                        ) : null}
                      </td>
                      <td className="px-3.5 py-3 font-bold tabular text-slate-950">{INR(row.totalAmount)}</td>
                      <td className="px-3.5 py-3 tabular text-slate-800">{INR(row.amountPaid)}</td>
                      <td className="px-3.5 py-3 font-semibold tabular text-amber-700">{INR(row.balance)}</td>
                      <td className="px-3.5 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={row.status} />
                          <StatusBadge status={row.paymentStatus} />
                          {row.paymentId ? (
                            <span className="font-mono text-[11px] text-slate-500">{row.paymentId}</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            className="compact border border-line bg-slate-100 text-slate-800 hover:bg-slate-200"
                            onClick={() => setOpenId(openId === row.id ? null : row.id)}
                          >
                            {openId === row.id ? 'Hide' : 'Edit'}
                          </button>
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                className="compact bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
                                disabled={isDeleting}
                                onClick={() => deleteRow(row.id)}
                              >
                                {isDeleting ? '…' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                className="compact border border-line bg-white text-slate-600 hover:bg-slate-50"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="compact border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                              onClick={() => setConfirmDeleteId(row.id)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {rows.map((row) =>
        openId === row.id ? (
          <Panel key={row.id} title={`Edit ${row.bookingCode}`} hint={`${row.dateLabel} · ${row.slotLabel}`}>
            <RowEditor
              booking={row}
              onSaved={load}
              onDeleted={(id) => setRows((prev) => prev.filter((item) => item.id !== id))}
              onClose={() => setOpenId(null)}
            />
          </Panel>
        ) : null,
      )}
    </div>
  )
}
