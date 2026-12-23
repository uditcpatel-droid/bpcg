'use client'

import { useCallback, useEffect, useState } from 'react'
import { adminGet, adminSend } from '@/lib/adminClient'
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

function RowEditor({ booking, onSaved, onClose }) {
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

  return (
    <div className="grid gap-3 border-t border-brand-200 bg-brand-50/60 p-3 md:grid-cols-4">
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
      <Field label="Customer name" className="md:col-span-2">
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
      <Field label="Remarks" className="md:col-span-2">
        <input value={draft.remarks} onChange={(e) => setDraft({ ...draft, remarks: e.target.value })} />
      </Field>
      <Field label="Cancellation reason" className="md:col-span-2">
        <input value={draft.cancelReason} onChange={(e) => setDraft({ ...draft, cancelReason: e.target.value })} />
      </Field>
      {booking.paymentId ? (
        <p className="text-xs font-bold text-brand-800 md:col-span-4">
          Payment reference: <span className="font-mono">{booking.paymentId}</span>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 md:col-span-4">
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
        <button type="button" className="compact ml-auto border border-line bg-white text-slate-700 hover:bg-slate-50" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}

function ManualBooking({ onCreated }) {
  const [form, setForm] = useState({ ...EMPTY_MANUAL, date: new Date().toISOString().slice(0, 10) })
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')
  const [canOverride, setCanOverride] = useState(false)

  const set = (key) => (event) => setForm({ ...form, [key]: event?.target ? event.target.value : event })

  async function submit(ignoreConflict = false) {
    setState('saving')
    setError('')
    try {
      const data = await adminSend('/api/admin/bookings', 'POST', { ...form, ignoreConflict })
      setState('saved')
      setCanOverride(false)
      onCreated(data.booking)
      setForm({ ...EMPTY_MANUAL, date: form.date })
    } catch (e) {
      setState('error')
      setError(e.message)
      setCanOverride(Boolean(e.canOverride))
    }
  }

  return (
    <Panel title="Add manual / offline booking" hint="Walk-in, phone call, or a tournament slot you booked yourself.">
      <div className="grid gap-3 md:grid-cols-4">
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
        <Field label="Amount paid">
          <input
            type="number"
            value={form.paidAmount}
            onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
            placeholder="leave blank = full"
          />
        </Field>
        <Field label="Override total price">
          <input
            type="number"
            value={form.amountOverride}
            onChange={(e) => setForm({ ...form, amountOverride: e.target.value })}
            placeholder="use calculated rate"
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
        <Field label="Remarks" className="md:col-span-2">
          <input value={form.remarks} onChange={set('remarks')} />
        </Field>
        <Field label="Notes from customer" className="md:col-span-2">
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
        <div className="grid gap-2 md:grid-cols-6">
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

      <div className="card overflow-x-auto">
        {loading ? (
          <EmptyState>Loading bookings…</EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState>No bookings match these filters.</EmptyState>
        ) : (
          <table className="w-full min-w-[860px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line bg-paper text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-600">
                {['Booking', 'Slot', 'Ground', 'Customer', 'Total', 'Paid', 'Balance', 'Status', ''].map((head) => (
                  <th key={head} className="px-3.5 py-3">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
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
                    <button
                      type="button"
                      className="compact border border-line bg-slate-100 text-slate-800 hover:bg-slate-200"
                      onClick={() => setOpenId(openId === row.id ? null : row.id)}
                    >
                      {openId === row.id ? 'Hide' : 'Edit'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {rows.map((row) =>
        openId === row.id ? (
          <Panel key={row.id} title={`Edit ${row.bookingCode}`} hint={`${row.dateLabel} · ${row.slotLabel}`}>
            <RowEditor booking={row} onSaved={load} onClose={() => setOpenId(null)} />
          </Panel>
        ) : null,
      )}
    </div>
  )
}
