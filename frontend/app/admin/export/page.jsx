'use client'

import { useMemo, useState } from 'react'
import { adminGet } from '@/lib/adminClient'
import { Field, Panel } from '@/components/AdminBits'

const STATUSES = ['all', 'pending', 'confirmed', 'cancel_requested', 'cancelled', 'completed', 'failed']
const PAY_STATUSES = ['paid', 'partial', 'unpaid', 'pending', 'failed', 'refunded']

function addDaysIso(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next.toISOString().slice(0, 10)
}

export default function AdminExport() {
  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const [filters, setFilters] = useState({ from: addDaysIso(today, -30), to: addDaysIso(today, 30), ground: '', status: 'all', paymentStatus: '' })
  const [preview, setPreview] = useState(null)

  const query = useMemo(() => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => value && value !== 'all' && params.set(key, value))
    return params.toString()
  }, [filters])

  async function countRows() {
    const data = await adminGet(`/api/admin/bookings?${query}&limit=2000`)
    setPreview(data.count)
  }

  const set = (key) => (event) => setFilters({ ...filters, [key]: event.target.value })

  return (
    <div className="space-y-4">
      <Panel title="Download Excel (.xlsx)" hint="One file with a Bookings sheet and a Monthly revenue sheet.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          <Field label="From">
            <input type="date" value={filters.from} onChange={set('from')} />
          </Field>
          <Field label="To">
            <input type="date" value={filters.to} onChange={set('to')} />
          </Field>
          <Field label="Ground">
            <select value={filters.ground} onChange={set('ground')}>
              <option value="">All grounds</option>
              <option value="big">Big</option>
              <option value="small">Small</option>
            </select>
          </Field>
          <Field label="Booking status">
            <select value={filters.status} onChange={set('status')}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Payment status">
            <select value={filters.paymentStatus} onChange={set('paymentStatus')}>
              <option value="">All</option>
              {PAY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <a
            className="btn btn-primary btn-sm"
            href={`/api/admin/export?${query}`}
            download
          >
            Download Excel
          </a>
          <a className="btn btn-outline btn-sm" href={`/api/admin/export?${query}&type=monthly`} download>
            Monthly revenue only
          </a>
          <button type="button" className="btn btn-ghost btn-sm" onClick={countRows}>
            Preview row count
          </button>
          {preview !== null ? (
            <span className="text-[13.5px] font-bold text-brand-900 tabular">{preview} bookings in this range</span>
          ) : null}
        </div>

        <p className="mt-4 text-xs text-slate-500">
          Columns: Booking ID, Date, Ground, Slot, Hours, Customer Name, Phone, Email, Amount, Paid, Balance, Payment
          Status, Payment Method, Payment ID, Status, Source, Notes, Created At.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Daily auto-email: point a cron job at <code>/api/cron/daily-summary</code> with the <code>CRON_SECRET</code>{' '}
          bearer token (already configured in <code>vercel.json</code>).
        </p>
      </Panel>
    </div>
  )
}
