'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { adminGet } from '@/lib/adminClient'
import { EmptyState, Panel } from '@/components/AdminBits'
import StatusBadge from '@/components/StatusBadge'

const INR = (value) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`

const TONES = { brand: 'text-brand-900', amber: 'text-amber-700', rose: 'text-rose-700' }

function Kpi({ label, value, sub, tone = 'brand' }) {
  return (
    <div className="card p-3.5 sm:p-5">
      <p className="eyebrow text-[10px] sm:text-[10.5px]">{label}</p>
      <p className={`mt-1.5 font-stadium text-[1.5rem] leading-none tabular sm:mt-2 sm:text-[1.95rem] ${TONES[tone] ?? TONES.brand}`}>
        {value}
      </p>
      {sub ? <p className="mt-1.5 text-[12px] text-slate-500 sm:text-[12.5px]">{sub}</p> : null}
    </div>
  )
}

/** Crisp dependency-free bar chart of collected revenue. */
function RevenueChart({ series }) {
  const max = Math.max(1, ...series.map((s) => s.collected))
  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex h-44 min-w-[420px] items-end gap-1.5 pt-4">
        {series.map((point) => (
          <div key={point.date} className="group flex flex-1 flex-col items-center justify-end gap-1.5">
            <span className="whitespace-nowrap text-[10px] font-semibold text-slate-600 opacity-0 tabular transition-opacity group-hover:opacity-100">
              {INR(point.collected)}
            </span>
            <div
              className="w-full rounded-t-md bg-brand-700 transition-colors group-hover:bg-brand-900"
              style={{ height: `${Math.max(3, (point.collected / max) * 124)}px` }}
              title={`${point.date} · ${INR(point.collected)} · ${point.count} bookings`}
            />
            <span className="text-[11px] font-medium text-slate-500 tabular">{point.date.slice(8)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function GroundSplit({ split }) {
  const entries = Object.values(split ?? {})
  const total = Math.max(1, entries.reduce((sum, e) => sum + e.collected, 0))
  return (
    <ul className="space-y-3.5">
      {entries.map((entry, i) => (
        <li key={entry.label}>
          <div className="flex items-baseline justify-between gap-2 text-[13.5px]">
            <span className="font-semibold text-slate-800">{entry.label}</span>
            <span className="font-bold text-brand-900 tabular">
              {INR(entry.collected)}{' '}
              <span className="text-[12px] font-normal text-slate-500">· {entry.count}</span>
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${i === 0 ? 'bg-brand-700' : 'bg-brand-400'}`}
              style={{ width: `${(entry.collected / total) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function AdminDashboard() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    adminGet('/api/admin/stats')
      .then(setStats)
      .catch((e) => setError(e.message))
  }, [])

  useEffect(load, [load])

  if (error) return <p className="field-error">{error}</p>
  if (!stats) return <EmptyState>Loading dashboard…</EmptyState>

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
        <Kpi label="Revenue today" value={INR(stats.totals.today.collected)} sub={`${stats.totals.today.count} bookings`} />
        <Kpi label="This week" value={INR(stats.totals.week.collected)} sub={`${stats.totals.week.count} bookings`} />
        <Kpi label="This month" value={INR(stats.totals.month.collected)} sub={`${stats.totals.month.count} bookings`} />
        <Kpi
          label="Balance to collect"
          value={INR(stats.unpaidBalance)}
          sub={`${stats.pendingPayments} awaiting payment`}
          tone="amber"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Revenue (last 14 days)"
          hint="Collected amount per booking date"
          className="lg:col-span-2"
          actions={
            <Link href="/admin/export" className="compact border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100">
              Excel export
            </Link>
          }
        >
          <RevenueChart series={stats.series} />
        </Panel>
        <Panel title="This month by ground" hint="Collected amount and booking count">
          <GroundSplit split={stats.groundSplit} />
          <div className="mt-5 space-y-1.5 border-t border-line pt-4 text-[13px] text-slate-600">
            <p>
              <span className="font-bold text-brand-900 tabular">{stats.bookingCount}</span> total bookings stored
            </p>
            <p>
              <span className="font-bold text-orange-700 tabular">{stats.cancelRequests}</span> cancellation requests waiting
            </p>
            <p className="text-[12px] text-slate-500 tabular">
              IST clock: {stats.clockIst} · today {stats.today}
            </p>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title={`Today (${stats.todayBookings.length})`}
          actions={
            <Link href="/admin/bookings" className="compact border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100">
              All bookings
            </Link>
          }
        >
          {stats.todayBookings.length === 0 ? (
            <EmptyState>No bookings today.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {stats.todayBookings.map((row) => (
                <li key={row.bookingCode} className="flex flex-wrap items-center gap-2.5 py-3 text-[13px]">
                  <span className="font-bold text-brand-900 tabular">{row.slot}</span>
                  <span className="text-slate-500">{row.ground}</span>
                  <span className="font-medium text-slate-900 tabular">
                    {row.customer} · {row.phone}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    <StatusBadge status={row.status} />
                    <span className="font-bold text-slate-900 tabular">{INR(row.paid)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Upcoming" hint="Next confirmed and pending bookings">
          {stats.upcoming.length === 0 ? (
            <EmptyState>Nothing upcoming.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {stats.upcoming.map((row) => (
                <li key={row.bookingCode} className="flex flex-wrap items-center gap-2.5 py-3 text-[13px]">
                  <span className="font-semibold text-slate-500 tabular">{row.date.slice(5)}</span>
                  <span className="font-bold text-brand-900 tabular">{row.slot}</span>
                  <span className="text-slate-500">{row.ground}</span>
                  <span className="truncate font-medium text-slate-900">{row.customer}</span>
                  <span className="ml-auto">
                    <StatusBadge status={row.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
