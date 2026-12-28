'use client'

import { useCallback, useEffect, useState } from 'react'
import { adminFetch, adminGet, adminSend, INR } from '@/lib/adminClient'
import { EmptyState, Field, Panel } from '@/components/AdminBits'
import StatusBadge from '@/components/StatusBadge'

const TONE = {
  confirmed: 'bg-brand-100 text-brand-900',
  pending: 'bg-amber-100 text-amber-900',
  cancel_requested: 'bg-orange-100 text-orange-900',
  completed: 'bg-sky-100 text-sky-900',
}

function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export default function AdminCalendar() {
  const [month, setMonth] = useState('')
  const [data, setData] = useState(null)
  const [selected, setSelected] = useState(null)
  const [error, setError] = useState('')
  const [block, setBlock] = useState({ date: '', ground: 'big', startTime: '00:00', endTime: '24:00', reason: 'Rain' })

  const load = useCallback(() => {
    if (!month) return
    adminGet(`/api/admin/calendar?month=${month}`)
      .then((result) => {
        setData(result)
        setSelected((current) => (current && current.startsWith(month) ? current : `${month}-${String(new Date().getUTCDate()).padStart(2, '0')}`))
      })
      .catch((e) => setError(e.message))
  }, [month])

  useEffect(() => {
    if (!month) {
      const now = new Date()
      setMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
      return
    }
    load()
  }, [month, load])

  async function blockDay() {
    try {
      await adminSend('/api/admin/blocked', 'POST', { ...block, date: block.date || dayEntry?.date })
      setBlock({ ...block, reason: '' })
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function unblock(id) {
    await adminFetch('/api/admin/blocked?id=' + id, { method: 'DELETE' })
    load()
  }

  if (!data) return <EmptyState>{error || 'Loading calendar…'}</EmptyState>

  const dayEntry = data.days.find((d) => d.date === selected) ?? null

  return (
    <div className="space-y-4">
      <Panel
        title={`Month view · ${month}`}
        hint="Booked slots, blocked slots and collected revenue for both grounds."
        actions={
          <>
            <button type="button" className="compact border border-line bg-white text-slate-700 hover:bg-slate-50" onClick={() => setMonth(shiftMonth(month, -1))}>
              ‹ Prev
            </button>
            <button type="button" className="compact bg-brand-800 text-white hover:bg-brand-900" onClick={() => setMonth(shiftMonth(month, 1))}>
              Next ›
            </button>
          </>
        }
      >
        <div className="space-y-5">
          {data.grounds.map((ground) => (
            <div key={ground.key}>
              <h3 className="mb-2 text-[14px] font-bold text-brand-900">{ground.label}</h3>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {data.days.map((day) => {
                  const info = day.grounds[ground.key]
                  const isToday = day.date === data.today
                  const isSelected = day.date === selected
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setSelected(day.date)}
                      className={`min-h-[54px] rounded-lg border p-1 text-left transition sm:min-h-[68px] sm:rounded-xl sm:p-1.5 lg:min-h-[82px] lg:p-2 ${
                        isSelected
                          ? 'border-brand-800 bg-brand-50 ring-1 ring-brand-800'
                          : isToday
                            ? 'border-amber-400 bg-amber-50/70'
                            : 'border-line bg-white hover:border-brand-300'
                      }`}
                    >
                      <span className="block text-[11.5px] font-bold text-slate-800 tabular sm:text-[12px]">{Number(day.date.slice(8))}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1 lg:hidden">
                        {info.booked.length > 0 ? (
                          <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-700 px-1 text-[9.5px] font-bold text-white tabular">
                            {info.booked.length}
                          </span>
                        ) : null}
                        {info.blocked.length > 0 ? (
                          <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />
                        ) : null}
                      </span>
                      <span className="mt-1 hidden space-y-0.5 lg:block">
                        {info.booked.slice(0, 2).map((row) => (
                          <span
                            key={row.bookingCode}
                            className={`block truncate rounded px-1 py-0.5 text-[10.5px] font-semibold leading-tight ${TONE[row.status] ?? 'bg-slate-100 text-slate-600'}`}
                          >
                            {row.startTime} {row.customer?.name?.split(' ')[0] ?? ''}
                          </span>
                        ))}
                        {info.booked.length > 2 ? (
                          <span className="block text-[10.5px] font-semibold text-slate-500">+{info.booked.length - 2} more</span>
                        ) : null}
                        {info.blocked.length ? (
                          <span className="block truncate rounded bg-rose-100 px-1 py-0.5 text-[10.5px] font-semibold text-rose-700">
                            Blocked: {info.blocked[0].reason}
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-1 hidden text-[10.5px] font-bold tabular text-brand-800 lg:block">{INR(info.revenue)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {dayEntry ? (
        <Panel title={`Day detail · ${dayEntry.date}`} hint="Morning + night bookings for the selected date.">
          <div className="grid gap-4 md:grid-cols-2">
            {data.grounds.map((ground) => {
              const info = dayEntry.grounds[ground.key]
              return (
                <div key={ground.key} className="rounded-2xl border border-slate-200 p-3">
                  <h4 className="text-[14px] font-bold text-brand-900">{ground.label}</h4>
                  <ul className="mt-2 space-y-2">
                    {info.booked.length === 0 ? <li className="text-xs text-slate-500">No bookings.</li> : null}
                    {info.booked.map((row) => (
                      <li key={row.bookingCode} className="rounded-xl bg-slate-50 p-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[12.5px] font-bold text-brand-800 tabular">{row.startTime}–{row.endTime}</span>
                          <StatusBadge status={row.status} />
                          <span className="ml-auto text-xs font-bold">{INR(row.paid)}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600">
                          {row.bookingCode} · {row.customer?.name} ·{' '}
                          <a className="underline" href={`tel:${row.customer?.phone}`}>
                            {row.customer?.phone}
                          </a>
                          {row.paymentStatus && row.paymentStatus !== 'paid' ? (
                            <span className="ml-1 font-bold text-amber-700">({row.paymentStatus})</span>
                          ) : null}
                        </p>
                      </li>
                    ))}
                    {info.blocked.map((row) => (
                      <li key={row.id} className="flex items-center gap-2 rounded-xl bg-rose-50 p-2">
                        <span className="text-[12.5px] font-semibold text-rose-700">
                          Blocked: {row.startTime}–{row.endTime} · {row.reason}
                        </span>
                        <button type="button" className="compact ml-auto bg-white" onClick={() => unblock(row.id)}>
                          Unblock
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] font-bold text-slate-500">
                    {info.hoursBooked} hrs booked · {INR(info.revenue)} collected
                  </p>
                </div>
              )
            })}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            <Field label="Block date">
              <input type="date" value={block.date || dayEntry.date} onChange={(e) => setBlock({ ...block, date: e.target.value })} />
            </Field>
            <Field label="Ground">
              <select value={block.ground} onChange={(e) => setBlock({ ...block, ground: e.target.value })}>
                <option value="big">Big</option>
                <option value="small">Small</option>
              </select>
            </Field>
            <Field label="From">
              <input value={block.startTime} onChange={(e) => setBlock({ ...block, startTime: e.target.value })} />
            </Field>
            <Field label="To">
              <input value={block.endTime} onChange={(e) => setBlock({ ...block, endTime: e.target.value })} />
            </Field>
            <Field label="Reason">
              <input value={block.reason} onChange={(e) => setBlock({ ...block, reason: e.target.value })} />
            </Field>
          </div>
          <button type="button" className="btn btn-outline btn-sm mt-3" onClick={blockDay}>
            Block these slots (rain / maintenance / tournament)
          </button>
        </Panel>
      ) : null}
    </div>
  )
}
