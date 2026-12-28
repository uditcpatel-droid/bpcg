'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { adminGet } from '@/lib/adminClient'
import { useApp } from '@/components/AppProvider'
import { isFull24Hours, prettyDate } from '@/lib/time'
import { EmptyState, Panel } from '@/components/AdminBits'
import StatusBadge from '@/components/StatusBadge'
import {
  ArrowRightIcon,
  BanIcon,
  CalendarIcon,
  ClipboardIcon,
  ClockIcon,
  DownloadIcon,
  PhoneIcon,
  RefreshIcon,
  RupeeIcon,
  TrophyIcon,
} from '@/components/Icons'

const INR = (value) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`
const compactInr = (value) => {
  const n = Math.round(Number(value) || 0)
  if (n >= 100000) return `₹${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`
  if (n >= 1000) return `₹${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return `₹${n}`
}

const KPI_TONES = {
  brand: {
    iconWrap: 'bg-brand-50 text-brand-800 border-brand-200',
    value: 'text-brand-950',
    bar: 'bg-brand-700',
  },
  emerald: {
    iconWrap: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    value: 'text-slate-950',
    bar: 'bg-emerald-600',
  },
  sky: {
    iconWrap: 'bg-sky-50 text-sky-800 border-sky-200',
    value: 'text-slate-950',
    bar: 'bg-sky-600',
  },
  amber: {
    iconWrap: 'bg-amber-50 text-amber-800 border-amber-200',
    value: 'text-amber-700',
    bar: 'bg-amber-500',
  },
}

const STATUS_META = [
  { key: 'confirmed', label: 'Confirmed', dot: 'bg-brand-700', pill: 'bg-brand-50 text-brand-900 border-brand-200' },
  { key: 'pending', label: 'Pending', dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-900 border-amber-200' },
  { key: 'cancel_requested', label: 'Cancel req', dot: 'bg-orange-500', pill: 'bg-orange-50 text-orange-900 border-orange-200' },
  { key: 'completed', label: 'Completed', dot: 'bg-sky-500', pill: 'bg-sky-50 text-sky-900 border-sky-200' },
  { key: 'cancelled', label: 'Cancelled', dot: 'bg-rose-400', pill: 'bg-rose-50 text-rose-800 border-rose-200' },
  { key: 'failed', label: 'Failed', dot: 'bg-slate-400', pill: 'bg-slate-100 text-slate-700 border-slate-200' },
]

function KpiCard({ label, value, sub, detail, progress, tone = 'brand', Icon, href }) {
  const styles = KPI_TONES[tone] ?? KPI_TONES.brand
  const inner = (
    <div className="card card-lift flex h-full flex-col p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2.5">
        <p className="eyebrow text-[10.5px]">{label}</p>
        {Icon ? (
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${styles.iconWrap}`}>
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <p className={`mt-2.5 font-stadium text-[2rem] leading-none tabular sm:text-[2.25rem] ${styles.value}`}>
        {value}
      </p>
      <div className="mt-auto pt-3">
        {typeof progress === 'number' ? (
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${styles.bar}`}
              style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
            />
          </div>
        ) : null}
        <p className="text-[12.5px] font-medium text-slate-600 tabular">{sub}</p>
        {detail ? <p className="mt-0.5 text-[11.5px] text-slate-400 tabular">{detail}</p> : null}
      </div>
    </div>
  )
  return href ? (
    <Link href={href} className="block h-full focus:outline-none">
      {inner}
    </Link>
  ) : (
    inner
  )
}

function RevenueAnalytics({ series, today }) {
  const [metric, setMetric] = useState('collected')
  const [hoverIdx, setHoverIdx] = useState(null)

  const summary = useMemo(() => {
    const totalCollected = series.reduce((s, p) => s + (p.collected || 0), 0)
    const totalBooked = series.reduce((s, p) => s + (p.booked || 0), 0)
    const totalCount = series.reduce((s, p) => s + (p.count || 0), 0)
    const peak = series.reduce(
      (best, p) => ((p[metric] || 0) > (best[metric] || 0) ? p : best),
      series[0] ?? { date: today, collected: 0, booked: 0, count: 0 },
    )
    return { totalCollected, totalBooked, totalCount, peak }
  }, [series, metric, today])

  const max = Math.max(0, ...series.map((s) => s[metric] || 0))
  const scaleMax = max > 0 ? max : 1
  const hasData = max > 0
  const active = hoverIdx !== null ? series[hoverIdx] : null

  return (
    <Panel
      title="14-day performance"
      hint="Daily collected revenue and confirmed booking volume"
      className="lg:col-span-2"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-line bg-paper p-0.5 text-[12px]">
            {[
              { id: 'collected', label: 'Revenue' },
              { id: 'count', label: 'Bookings' },
            ].map((tab) => {
              const on = metric === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMetric(tab.id)}
                  className={`rounded-full px-3 py-1 font-semibold transition ${
                    on ? 'bg-brand-800 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
          <Link
            href="/admin/export"
            className="compact border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            Export
          </Link>
        </div>
      }
    >
      {/* Interactive readout line */}
      <div className="mb-3 flex min-h-[28px] flex-wrap items-center justify-between gap-2 rounded-xl bg-paper px-3 py-1.5 text-[12px]">
        {active ? (
          <>
            <span className="font-semibold text-slate-900 tabular">
              {active.date === today ? 'Today · ' : ''}
              {prettyDate(active.date)}
            </span>
            <span className="flex flex-wrap items-center gap-3 text-slate-600 tabular">
              <span>
                Collected: <strong className="text-brand-900">{INR(active.collected)}</strong>
              </span>
              <span>
                Booked: <strong className="text-slate-900">{INR(active.booked)}</strong>
              </span>
              <span>
                Slots: <strong className="text-slate-900">{active.count}</strong>
              </span>
            </span>
          </>
        ) : (
          <span className="text-slate-500">
            {hasData ? 'Hover or tap any day bar to inspect collected and booked totals.' : 'No confirmed revenue recorded in the last 14 days yet.'}
          </span>
        )}
      </div>

      {/* Chart area with dashed gridlines */}
      <div className="relative overflow-x-auto pb-1">
        <div className="flex min-w-[460px] gap-2.5">
          {/* Y-axis ticks */}
          <div className="flex h-48 w-11 shrink-0 flex-col justify-between pb-6 pt-1 text-right text-[11px] font-medium text-slate-400 tabular">
            <span>{metric === 'collected' ? compactInr(hasData ? max : 0) : hasData ? max : 0}</span>
            <span>{metric === 'collected' ? compactInr(hasData ? max / 2 : 0) : hasData ? Math.round(max / 2) : 0}</span>
            <span>{metric === 'collected' ? '₹0' : '0'}</span>
          </div>

          {/* Bars + gridlines */}
          <div className="relative h-48 flex-1 pb-6 pt-1">
            <div className="pointer-events-none absolute inset-x-0 bottom-6 top-1 flex flex-col justify-between">
              <div className="border-t border-dashed border-line" />
              <div className="border-t border-dashed border-line" />
              <div className="border-t border-line-strong" />
            </div>

            {!hasData ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-8 top-1 z-10 flex items-center justify-center">
                <div className="rounded-xl border border-dashed border-line-strong bg-white/90 px-4 py-2.5 text-center shadow-xs">
                  <p className="text-[12.5px] font-semibold text-slate-700">No confirmed {metric === 'collected' ? 'revenue' : 'bookings'} yet</p>
                  <p className="mt-0.5 text-[11.5px] text-slate-500">Confirmed &amp; paid bookings appear here automatically.</p>
                </div>
              </div>
            ) : null}

            <div className="relative z-10 flex h-full items-end gap-1.5 sm:gap-2">
              {series.map((point, idx) => {
                const val = point[metric] || 0
                const pct = hasData ? (val / scaleMax) * 100 : 0
                const isToday = point.date === today
                const isHovered = hoverIdx === idx
                return (
                  <button
                    key={point.date}
                    type="button"
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    onFocus={() => setHoverIdx(idx)}
                    onBlur={() => setHoverIdx(null)}
                    onClick={() => setHoverIdx(isHovered ? null : idx)}
                    aria-label={`${point.date}: ${INR(point.collected)} collected, ${point.count} bookings`}
                    className="group flex h-full flex-1 flex-col items-center justify-end focus:outline-none"
                  >
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        className={`w-full max-w-[28px] rounded-t-md transition-all duration-300 ${
                          val === 0
                            ? 'h-[3px] rounded-full bg-slate-200'
                            : isHovered
                              ? 'bg-brand-950 shadow-sm'
                              : isToday
                                ? 'bg-gradient-to-t from-brand-800 to-brand-500 ring-1 ring-lime/60'
                                : 'bg-brand-700 group-hover:bg-brand-900'
                        }`}
                        style={val === 0 ? undefined : { height: `${Math.max(8, pct)}%` }}
                      />
                    </div>
                  </button>
                )
              })}
            </div>

            {/* X-axis dates */}
            <div className="absolute inset-x-0 bottom-0 flex gap-1.5 sm:gap-2">
              {series.map((point, idx) => {
                const isToday = point.date === today
                return (
                  <span
                    key={point.date}
                    className={`flex-1 text-center text-[11px] tabular ${
                      isToday
                        ? 'font-bold text-brand-900'
                        : hoverIdx === idx
                          ? 'font-semibold text-slate-900'
                          : 'font-medium text-slate-400'
                    }`}
                  >
                    {point.date.slice(8)}
                  </span>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 14-day summary footer */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-line pt-4 sm:grid-cols-4">
        <SummaryStat label="14d collected" value={INR(summary.totalCollected)} tone="brand" />
        <SummaryStat label="14d booked" value={INR(summary.totalBooked)} />
        <SummaryStat label="14d confirmed" value={String(summary.totalCount)} />
        <SummaryStat
          label="Peak day"
          value={
            (summary.peak?.[metric] || 0) > 0
              ? `${summary.peak.date.slice(5)} · ${metric === 'collected' ? compactInr(summary.peak.collected) : summary.peak.count}`
              : '—'
          }
        />
      </div>
    </Panel>
  )
}

function SummaryStat({ label, value, tone }) {
  return (
    <div className="rounded-xl bg-paper px-3 py-2.5">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">{label}</p>
      <p className={`mt-1 text-[15px] font-bold tabular ${tone === 'brand' ? 'text-brand-900' : 'text-slate-950'}`}>
        {value}
      </p>
    </div>
  )
}

function GroundSplitCard({ split, statusCounts, bookingCount }) {
  const entries = Object.entries(split ?? {}).map(([key, item]) => ({ key, ...item }))
  const totalCollected = entries.reduce((s, e) => s + (e.collected || 0), 0)
  const totalCount = entries.reduce((s, e) => s + (e.count || 0), 0)
  const useCount = totalCollected === 0 && totalCount > 0
  const denom = Math.max(1, useCount ? totalCount : totalCollected)

  const big = entries[0] ?? { label: 'Big Ground (65m)', collected: 0, count: 0 }
  const bigVal = useCount ? big.count : big.collected
  const bigShare = totalCollected > 0 || totalCount > 0 ? Math.round((bigVal / denom) * 100) : 50
  const radius = 36
  const circ = 2 * Math.PI * radius
  const dash = (bigShare / 100) * circ

  return (
    <Panel title="Ground split & status" hint="This month's confirmed activity">
      <div className="flex items-center gap-4">
        <div className="relative h-24 w-24 shrink-0">
          <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="48" cy="48" r={radius} fill="none" stroke="#e4e8e5" strokeWidth="11" />
            {totalCollected > 0 || totalCount > 0 ? (
              <>
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  stroke="#0c3823"
                  strokeWidth="11"
                  strokeDasharray={`${dash} ${circ}`}
                  strokeLinecap="round"
                />
                {bigShare < 100 ? (
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke="#8db8a0"
                    strokeWidth="11"
                    strokeDasharray={`${circ - dash} ${circ}`}
                    strokeDashoffset={-dash}
                  />
                ) : null}
              </>
            ) : null}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-stadium text-[1.25rem] leading-none text-slate-950 tabular">
              {totalCount}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              slots
            </span>
          </div>
        </div>

        <ul className="min-w-0 flex-1 space-y-3">
          {entries.map((entry, idx) => {
            const pct = totalCollected > 0 || totalCount > 0
              ? Math.round(((useCount ? entry.count : entry.collected) / denom) * 100)
              : 0
            return (
              <li key={entry.key}>
                <div className="flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-800">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${idx === 0 ? 'bg-brand-800' : 'bg-brand-300'}`} />
                    <span className="truncate">{entry.label}</span>
                  </span>
                  <span className="shrink-0 font-bold text-brand-900 tabular">{INR(entry.collected)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular">
                  <span>{entry.count} booking{entry.count === 1 ? '' : 's'}</span>
                  <span>{pct}%</span>
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {/* All-time status breakdown */}
      <div className="mt-5 border-t border-line pt-4">
        <div className="mb-2.5 flex items-center justify-between">
          <p className="eyebrow text-[10px]">All stored bookings</p>
          <span className="text-[12px] font-bold text-slate-900 tabular">{bookingCount} total</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {STATUS_META.map((s) => {
            const n = statusCounts?.[s.key] ?? 0
            return (
              <div
                key={s.key}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11.5px] ${
                  n > 0 ? s.pill : 'border-line bg-paper/60 text-slate-400'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5 font-medium">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${n > 0 ? s.dot : 'bg-slate-300'}`} />
                  <span className="truncate">{s.label}</span>
                </span>
                <span className="font-bold tabular">{n}</span>
              </div>
            )
          })}
        </div>
      </div>
    </Panel>
  )
}

function ScheduleRow({ row, showDate = false }) {
  const balance = Math.max(0, (row.amount || 0) - (row.paid || 0))
  return (
    <li className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="shrink-0 rounded-xl border border-line bg-paper px-2.5 py-1.5 text-center">
          {showDate ? (
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 tabular">
              {row.date.slice(5)}
            </p>
          ) : null}
          <p className="text-[12px] font-bold text-brand-900 tabular whitespace-nowrap">{row.slot}</p>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate text-[13.5px] font-semibold text-slate-950">{row.customer || 'Walk-in'}</p>
            <StatusBadge status={row.status} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-slate-500">
            <span>{row.ground}</span>
            <span className="font-mono text-[11px] text-slate-400">{row.bookingCode}</span>
            {row.phone ? (
              <a
                href={`tel:${row.phone}`}
                className="inline-flex items-center gap-1 font-medium text-brand-700 tabular hover:underline"
              >
                <PhoneIcon className="h-3 w-3" />
                {row.phone}
              </a>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-dashed border-line pt-2 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
        <p className="text-[13.5px] font-bold text-slate-950 tabular">
          {INR(row.paid)}
          {row.amount > 0 ? <span className="text-[11.5px] font-normal text-slate-400"> / {INR(row.amount)}</span> : null}
        </p>
        {balance > 0 ? (
          <span className="text-[11px] font-semibold text-amber-700 tabular">Due {INR(balance)}</span>
        ) : (
          <span className="text-[11px] font-semibold text-brand-700">Settled</span>
        )}
      </div>
    </li>
  )
}

export default function AdminDashboard() {
  const { settings } = useApp()
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(() => {
    setRefreshing(true)
    adminGet('/api/admin/stats')
      .then((data) => {
        setStats(data)
        setError('')
      })
      .catch((e) => setError(e.message))
      .finally(() => setRefreshing(false))
  }, [])

  useEffect(load, [load])

  const open24 = isFull24Hours(settings?.morningWindow, settings?.nightWindow)

  if (error) return <p className="field-error">{error}</p>
  if (!stats) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    )
  }

  const todayPct = stats.totals.today.booked > 0 ? (stats.totals.today.collected / stats.totals.today.booked) * 100 : 0
  const weekPct = stats.totals.week.booked > 0 ? (stats.totals.week.collected / stats.totals.week.booked) * 100 : 0
  const monthPct = stats.totals.month.booked > 0 ? (stats.totals.month.collected / stats.totals.month.booked) * 100 : 0
  const hasAttention = stats.pendingPayments > 0 || stats.cancelRequests > 0

  return (
    <div className="space-y-5">
      {/* Stadium hero overview bar */}
      <section className="cta-banner relative overflow-hidden rounded-2xl p-5 text-white shadow-sm sm:p-6">
        <div className="pitch-stripes pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/90 ring-1 ring-white/15">
                <span className="h-1.5 w-1.5 rounded-full bg-lime" />
                Live · {stats.clockIst} IST
              </span>
              {open24 ? (
                <span className="inline-flex items-center rounded-full bg-lime/20 px-2.5 py-0.5 text-[11px] font-semibold text-lime ring-1 ring-lime/35">
                  Open 24 Hours
                </span>
              ) : null}
              <span className="text-[11.5px] font-medium text-white/70 tabular">{prettyDate(stats.today)}</span>
            </div>
            <h2 className="mt-2.5 font-stadium text-[1.9rem] leading-none tracking-wide text-white sm:text-[2.25rem]">
              Ground Control
            </h2>
            <p className="mt-1.5 max-w-xl text-[13px] text-white/75">
              Track today&apos;s bookings, payments awaiting verification, and 14-day revenue across both turf grounds.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Link href="/admin/bookings" className="btn btn-lime btn-sm">
                <ClipboardIcon className="h-3.5 w-3.5" />
                Manage bookings
              </Link>
              <Link href="/admin/calendar" className="btn btn-outline-light btn-sm">
                <CalendarIcon className="h-3.5 w-3.5" />
                Calendar
              </Link>
              <Link href="/admin/blocked" className="btn btn-outline-light btn-sm">
                <BanIcon className="h-3.5 w-3.5" />
                Block slot
              </Link>
              <button
                type="button"
                onClick={load}
                disabled={refreshing}
                className="btn btn-outline-light btn-sm"
                aria-label="Refresh dashboard"
              >
                <RefreshIcon className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-2.5 lg:w-[320px] lg:shrink-0">
            <div className="rounded-xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur-xs">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/65">Stored</p>
              <p className="mt-1 font-stadium text-[1.6rem] leading-none text-white tabular">{stats.bookingCount}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur-xs">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/65">Pending</p>
              <p className={`mt-1 font-stadium text-[1.6rem] leading-none tabular ${stats.pendingPayments > 0 ? 'text-lime' : 'text-white'}`}>
                {stats.pendingPayments}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur-xs">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/65">Cancels</p>
              <p className={`mt-1 font-stadium text-[1.6rem] leading-none tabular ${stats.cancelRequests > 0 ? 'text-amber-300' : 'text-white'}`}>
                {stats.cancelRequests}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Attention strip (shown when action is needed) */}
      {hasAttention ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-950">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-medium">
            {stats.pendingPayments > 0 ? (
              <span>
                <strong className="tabular">{stats.pendingPayments}</strong> booking{stats.pendingPayments === 1 ? '' : 's'} awaiting payment verification
              </span>
            ) : null}
            {stats.cancelRequests > 0 ? (
              <span>
                <strong className="tabular">{stats.cancelRequests}</strong> cancellation request{stats.cancelRequests === 1 ? '' : 's'} to review
              </span>
            ) : null}
          </div>
          <Link
            href="/admin/bookings"
            className="inline-flex items-center gap-1 font-bold text-amber-900 underline underline-offset-2 hover:text-amber-950"
          >
            Review now
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : null}

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Revenue today"
          value={INR(stats.totals.today.collected)}
          sub={`${stats.totals.today.count} booking${stats.totals.today.count === 1 ? '' : 's'} today`}
          detail={stats.totals.today.booked > 0 ? `Booked ${INR(stats.totals.today.booked)}` : 'No confirmed slot value yet'}
          progress={stats.totals.today.booked > 0 ? todayPct : undefined}
          tone="brand"
          Icon={RupeeIcon}
        />
        <KpiCard
          label="This week"
          value={INR(stats.totals.week.collected)}
          sub={`${stats.totals.week.count} booking${stats.totals.week.count === 1 ? '' : 's'} · 7 days`}
          detail={stats.totals.week.booked > 0 ? `Booked ${INR(stats.totals.week.booked)}` : 'No confirmed slot value yet'}
          progress={stats.totals.week.booked > 0 ? weekPct : undefined}
          tone="emerald"
          Icon={CalendarIcon}
        />
        <KpiCard
          label="This month"
          value={INR(stats.totals.month.collected)}
          sub={`${stats.totals.month.count} booking${stats.totals.month.count === 1 ? '' : 's'} this month`}
          detail={stats.totals.month.booked > 0 ? `Booked ${INR(stats.totals.month.booked)}` : 'No confirmed slot value yet'}
          progress={stats.totals.month.booked > 0 ? monthPct : undefined}
          tone="sky"
          Icon={TrophyIcon}
        />
        <KpiCard
          label="Balance to collect"
          value={INR(stats.unpaidBalance)}
          sub={`${stats.pendingPayments} awaiting payment`}
          detail="Tap to open bookings"
          tone="amber"
          Icon={ClockIcon}
          href="/admin/bookings"
        />
      </div>

      {/* Analytics + Ground split */}
      <div className="grid gap-4 lg:grid-cols-3">
        <RevenueAnalytics series={stats.series} today={stats.today} />
        <GroundSplitCard
          split={stats.groundSplit}
          statusCounts={stats.statusCounts}
          bookingCount={stats.bookingCount}
        />
      </div>

      {/* Schedule lists */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title={`Today's schedule (${stats.todayBookings.length})`}
          hint={prettyDate(stats.today)}
          actions={
            <Link href="/admin/bookings" className="compact border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100">
              All bookings
            </Link>
          }
        >
          {stats.todayBookings.length === 0 ? (
            <EmptyState>
              No bookings scheduled today.{' '}
              <Link href="/admin/bookings" className="font-semibold text-brand-800 underline underline-offset-2">
                Add a walk-in booking
              </Link>
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {stats.todayBookings.map((row) => (
                <ScheduleRow key={row.bookingCode} row={row} />
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={`Upcoming (${stats.upcoming.length})`}
          hint="Next confirmed, pending & cancel-requested slots"
          actions={
            <Link href="/admin/calendar" className="compact border border-line bg-white text-slate-700 hover:bg-slate-50">
              Open calendar
            </Link>
          }
        >
          {stats.upcoming.length === 0 ? (
            <EmptyState>Nothing upcoming yet.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {stats.upcoming.map((row) => (
                <ScheduleRow key={row.bookingCode} row={row} showDate />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
