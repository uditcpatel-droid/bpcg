'use client'

import { useMemo } from 'react'
import { useApp } from './AppProvider'
import { addDays, dayOfWeek, prettyDate, WEEKDAY_LABELS } from '@/lib/time'

/** Horizontal day strip + native date picker matching the clean formal booking desk. */
export default function DateStrip({ value, onChange }) {
  const { t, today, settings } = useApp()
  const base = today ?? new Date().toISOString().slice(0, 10)
  const maxDays = Number(settings.maxAdvanceDays || 60)

  const days = useMemo(() => {
    const list = []
    for (let i = 0; i < Math.min(14, maxDays); i += 1) {
      const date = addDays(base, i)
      list.push({
        date,
        dow: WEEKDAY_LABELS[dayOfWeek(date)].slice(0, 3),
        day: date.slice(8),
        weekend: dayOfWeek(date) === 0 || dayOfWeek(date) === 6,
      })
    }
    return list
  }, [base, maxDays])

  return (
    <div className="space-y-4">
      <div className="hide-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {days.map((day, i) => {
          const active = value === day.date
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onChange(day.date)}
              className={`w-[72px] shrink-0 rounded-xl border px-2 py-3 text-center transition ${
                active
                  ? 'border-brand-900 bg-brand-800 text-white shadow-sm'
                  : 'border-line bg-white text-slate-800 hover:border-brand-400 hover:bg-brand-50/40'
              }`}
            >
              <span className={`block text-[11px] font-semibold ${active ? 'text-white/80' : 'text-slate-500'}`}>
                {i === 0 ? t('book.today') : i === 1 ? t('book.tomorrow') : day.dow}
              </span>
              <span className="mt-0.5 block font-stadium text-[1.45rem] leading-tight tabular">
                {day.day}
              </span>
              <span
                className={`mt-0.5 block text-[10px] font-semibold uppercase tracking-wide ${
                  active ? 'text-lime' : day.weekend ? 'text-amber-700' : 'text-brand-700'
                }`}
              >
                {day.weekend ? 'Wknd' : 'Wkdy'}
              </span>
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="date"
          value={value}
          min={base}
          max={addDays(base, maxDays)}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="min-w-[180px] flex-1"
          aria-label={t('book.step1')}
        />
        {value ? (
          <span className="whitespace-nowrap rounded-lg border border-line bg-paper px-3 py-2 text-[13px] font-semibold text-slate-700">
            {prettyDate(value)}
          </span>
        ) : null}
      </div>
    </div>
  )
}
