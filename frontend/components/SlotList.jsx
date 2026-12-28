'use client'

import { useMemo } from 'react'
import { useApp, money } from './AppProvider'
import { fromMinutes, prettyRange, prettyTime, toMinutes } from '@/lib/time'

function clock(hhmm) {
  return prettyTime(hhmm).replace(':00', '')
}

function windowSpan(win) {
  if (!win?.start || !win?.end) return ''
  const end = win.end === '24:00' ? '12 AM' : clock(win.end)
  return `${clock(win.start)}–${end}`
}

function reasonLabel(group, t) {
  if (group.blockedReason?.startsWith('Blocked')) return t('book.blocked')
  if (group.blockedReason === 'Held by another payment') return t('book.held')
  if (group.blockedReason === 'Already started') return t('book.blocked')
  return t('book.booked')
}

export default function SlotList({
  availability,
  loading,
  selected,
  onSelect,
  session,
  onSession,
  open24 = false,
  morningWindow,
  nightWindow,
  onNextDay,
}) {
  const { t } = useApp()
  const groups = useMemo(() => {
    const map = new Map()
    for (const slot of availability?.slots ?? []) {
      const key = `${slot.session}-${slot.startTime}`
      if (!map.has(key)) map.set(key, { key, session: slot.session, startTime: slot.startTime, options: [] })
      map.get(key).options.push(slot)
    }
    return [...map.values()].map((group) => {
      group.options.sort((a, b) => a.hours - b.hours)
      group.anyAvailable = group.options.some((o) => o.available)
      group.blockedReason = group.options.find((o) => o.reason)?.reason ?? null
      return group
    })
  }, [availability])

  const active =
    selected && groups.find((group) => group.startTime === selected.startTime && group.session === selected.session)
  const availableHours = active?.options.filter((option) => option.available) ?? []
  const maxHours = availableHours.length ? Math.max(...availableHours.map((option) => option.hours)) : 0
  const sample = groups[0]?.options?.[0]
  const dayType = availability?.dayType
  const rateNote = !sample
    ? ''
    : session === 'night'
      ? `${money(sample.perHourRate ?? sample.price)}${t('book.perHour')} · all days`
      : `${money(sample.perHourRate ?? sample.price)}${t('book.perHour')}${sample.blockRate ? ` (${money(sample.blockRate)} / ${sample.blockHours ?? 3} hrs)` : ''}${dayType ? ` · ${dayType === 'weekend' ? 'Sat & Sun' : 'Mon–Fri'}` : ''}`

  function chooseStart(group) {
    const open = group.options.filter((option) => option.available)
    const kept = open.find((option) => selected && option.hours === selected.hours)
    onSelect(kept || open[0] || group.options[0])
  }

  function chooseHours(hours) {
    const option = active?.options.find((item) => item.hours === hours && item.available)
    if (option) onSelect(option)
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[1.25rem] font-bold tracking-[-0.015em] text-slate-950">{t('book.pickSlot')}</h2>
        {open24 ? (
          <span className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-900">
            Open 24 Hours
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500">{t('book.pickHint')}</p>

      <div className="mt-5 flex w-full rounded-full border border-line bg-paper p-1 sm:inline-flex sm:w-auto">
        {['morning', 'night'].map((key) => {
          const on = session === key
          const span = windowSpan(key === 'morning' ? morningWindow : nightWindow)
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSession?.(key)}
              className={`inline-flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-4 py-2 text-[13px] font-semibold leading-none transition sm:flex-none sm:flex-row sm:gap-2 ${
                on ? 'bg-brand-800 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {key === 'morning' ? <SunIcon /> : <MoonIcon />}
                {t(`book.${key}`)}
              </span>
              {span && open24 ? (
                <span
                  className={`text-[10.5px] font-medium tabular ${
                    on ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  {span}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {loading ? <p className="py-8 text-center text-[13.5px] font-medium text-slate-500">{t('common.loading')}</p> : null}
      {!loading && !groups.length ? (
        <p className="mt-5 rounded-xl bg-paper py-8 text-center text-[13.5px] text-slate-500">
          No slots for this date.
        </p>
      ) : null}

      {!loading && groups.length ? (() => {
        const earlyNight = session === 'night' ? groups.filter((g) => g.startTime < '12:00') : []
        const eveningNight = session === 'night' ? groups.filter((g) => g.startTime >= '12:00') : []
        const hasSplitNight = earlyNight.length > 0 && eveningNight.length > 0
        const earlyRange = hasSplitNight
          ? `${clock(earlyNight[0].startTime)} – ${clock(fromMinutes(toMinutes(earlyNight[earlyNight.length - 1].startTime) + 60))}`
          : ''
        const eveningRange = hasSplitNight
          ? `${clock(eveningNight[0].startTime)} – ${clock(fromMinutes(toMinutes(eveningNight[eveningNight.length - 1].startTime) + 60))}`
          : ''
        const sections = hasSplitNight
          ? [
              { label: `Late night (${earlyRange})`, items: earlyNight },
              { label: `Evening / Night (${eveningRange})`, items: eveningNight },
            ]
          : [{ label: null, items: groups }]

        return (
        <div className="mt-6">
          <p className="eyebrow">
            {t('book.startTime')}
            {rateNote ? <span className="ml-1.5 text-slate-700">· {rateNote}</span> : null}
          </p>
          <div className="mt-3 space-y-4">
            {sections.map((section, idx) => (
              <div key={section.label || idx}>
                {section.label ? (
                  <p className="mb-2 text-[11.5px] font-semibold text-slate-500">{section.label}</p>
                ) : null}
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5">
                  {section.items.map((group) => {
                    const picked = active?.startTime === group.startTime
                    const disabled = !group.anyAvailable
                    return (
                      <button
                        key={group.key}
                        type="button"
                        disabled={disabled}
                        title={disabled ? reasonLabel(group, t) : clock(group.startTime)}
                        onClick={() => chooseStart(group)}
                        className={`min-h-[46px] rounded-xl border px-2 py-2.5 text-[13px] font-semibold tabular transition sm:px-2.5 sm:text-[13.5px] ${
                          picked
                            ? 'border-brand-900 bg-brand-800 text-white shadow-xs'
                            : disabled
                              ? 'cursor-not-allowed border-line bg-slate-100/70 text-slate-400 line-through'
                              : 'border-line-strong bg-white text-slate-800 hover:border-brand-600 hover:bg-brand-50/40'
                        }`}
                      >
                        {clock(group.startTime)}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          {!active ? (
            <p className="mt-4 text-[13px] text-slate-500">{t('book.tapStart')}</p>
          ) : (
            <div className="mt-5 space-y-3.5 rounded-xl border border-brand-200 bg-brand-50/45 p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="eyebrow text-brand-800">{t('book.duration')}</p>
                  <p className="mt-1 text-[14px] text-slate-700 tabular">
                    {prettyRange(selected.startTime, selected.endTime)} ·{' '}
                    <span className="font-bold text-brand-950">{money(selected.price)}</span>
                    {selected.dueNow < selected.price ? (
                      <span className="ml-1.5 text-[12px] font-medium text-slate-500">
                        ({money(selected.dueNow)} advance)
                      </span>
                    ) : null}
                  </p>
                </div>

                {availableHours.length > 1 ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={t('book.fewerHours')}
                      disabled={!availableHours.some((option) => option.hours === selected.hours - 1)}
                      onClick={() => chooseHours(selected.hours - 1)}
                      className="grid h-9 w-9 place-items-center rounded-full border border-line-strong bg-white text-base font-semibold text-brand-900 transition hover:border-brand-600 disabled:opacity-35"
                    >
                      −
                    </button>
                    <span className="w-7 text-center font-stadium text-[1.3rem] text-brand-950 tabular">
                      {selected.hours}
                    </span>
                    <button
                      type="button"
                      aria-label={t('book.moreHours')}
                      disabled={selected.hours >= maxHours}
                      onClick={() => chooseHours(selected.hours + 1)}
                      className="grid h-9 w-9 place-items-center rounded-full border border-line-strong bg-white text-base font-semibold text-brand-900 transition hover:border-brand-600 disabled:opacity-35"
                    >
                      +
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full border border-brand-200 bg-white px-3 py-1 text-[12px] font-semibold text-brand-900 tabular">
                    {session === 'night'
                      ? `${selected.hours} ${selected.hours > 1 ? 'hrs' : 'hr'} · ${money(selected.price)}`
                      : `${selected.hours} ${selected.hours > 1 ? t('book.hours') : t('book.hour')} block`}
                  </span>
                )}
              </div>

              {availableHours.length > 1 ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {availableHours.map((option) => {
                    const picked = option.hours === selected.hours
                    return (
                      <button
                        key={option.hours}
                        type="button"
                        onClick={() => chooseHours(option.hours)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[12.5px] font-semibold tabular transition ${
                          picked
                            ? 'border-brand-900 bg-brand-800 text-white shadow-xs'
                            : 'border-line-strong bg-white text-slate-800 hover:border-brand-500 hover:bg-brand-50/40'
                        }`}
                      >
                        <span>
                          {option.hours} {option.hours > 1 ? 'hrs' : 'hr'}
                        </span>
                        <span className={picked ? 'text-lime' : 'text-brand-800'}>
                          {money(option.price)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : null}

              {maxHours > 0 ? (
                <p className="text-[12px] text-slate-600">
                  {t('book.upTo', {
                    n: maxHours,
                    unit: maxHours > 1 ? t('book.hours') : t('book.hour'),
                    time: clock(selected.startTime),
                  })}
                  {session === 'morning' && dayType
                    ? ` · ${dayType === 'weekend' ? 'Weekend (Sat & Sun)' : 'Weekday (Mon–Fri)'} rate`
                    : ''}
                </p>
              ) : null}
              {session === 'night' && hasSplitNight && selected.endTime === '24:00' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200/80 bg-white/80 px-3 py-2 text-[12px] text-slate-700">
                  <span>Ends at midnight (12 AM). Need more hours past midnight?</span>
                  {onNextDay ? (
                    <button
                      type="button"
                      onClick={onNextDay}
                      className="font-semibold text-brand-800 underline decoration-brand-400 underline-offset-2 transition hover:text-brand-950"
                    >
                      Book 12 AM next day →
                    </button>
                  ) : null}
                </div>
              ) : null}
              {selected.specialApplied ? (
                <p className="text-[12px] font-semibold text-amber-800">{t('pricing.special')}</p>
              ) : null}
            </div>
          )}
        </div>
        )
      })() : null}
    </div>
  )
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path d="M21 14.5A8.5 8.5 0 1 1 9.5 3 7 7 0 0 0 21 14.5z" strokeLinejoin="round" />
    </svg>
  )
}
