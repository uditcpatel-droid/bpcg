'use client'

import Link from 'next/link'
import { useApp, money } from './AppProvider'
import { isFull24Hours, prettyTime } from '@/lib/time'
import { ArrowRightIcon } from './Icons'

/** Reference-style clean horizontal tariff table sourced live from admin pricing. */
export default function PricingTable({ compact = false }) {
  const { pricing, settings, t } = useApp()
  if (!pricing) {
    return (
      <section id="pricing" className={compact ? '' : 'bg-white py-14 sm:py-16 md:py-20'}>
        <div className={compact ? '' : 'mx-auto max-w-6xl px-4 sm:px-6'}>
          {!compact ? <h2 className="section-heading">{t('section.pricing')}</h2> : null}
          <p className="mt-3 text-[14px] text-slate-500">{t('common.loading')}</p>
        </div>
      </section>
    )
  }

  const blockHours = Number(pricing.big?.blockHours ?? settings.morningBlockHours ?? 3)
  const smallBlockHours = Number(pricing.small?.blockHours ?? settings.morningBlockHours ?? 3)
  const morningWindow = `${prettyTime(settings.morningWindow.start).replace(':00', '')} – ${prettyTime(settings.morningWindow.end).replace(':00', '')}`
  const nightEnd =
    settings.nightWindow.end === '24:00' ? '12 AM' : prettyTime(settings.nightWindow.end).replace(':00', '')
  const nightWindow = `${prettyTime(settings.nightWindow.start).replace(':00', '')} – ${nightEnd}`
  const open24 = isFull24Hours(settings.morningWindow, settings.nightWindow)

  const rows = [
    {
      key: 'weekday_morning',
      title: `Morning · Weekday (${blockHours} Hours)`,
      sub: `Mon–Fri · ${morningWindow} · choose any hours`,
      big: pricing.big?.weekdayMorning,
      bigUnit: `/ ${blockHours} HRS`,
      bigNote: `${money(Number(pricing.big?.weekdayMorning || 0) / blockHours)}/hr`,
      small: pricing.small?.weekdayMorning,
      smallUnit: `/ ${smallBlockHours} HRS`,
      smallNote: `${money(Number(pricing.small?.weekdayMorning || 0) / smallBlockHours)}/hr`,
    },
    {
      key: 'weekend_morning',
      title: `Morning · Weekend (${blockHours} Hours)`,
      sub: `Sat & Sun · ${morningWindow} · choose any hours`,
      big: pricing.big?.weekendMorning,
      bigUnit: `/ ${blockHours} HRS`,
      bigNote: `${money(Number(pricing.big?.weekendMorning || 0) / blockHours)}/hr`,
      small: pricing.small?.weekendMorning,
      smallUnit: `/ ${smallBlockHours} HRS`,
      smallNote: `${money(Number(pricing.small?.weekendMorning || 0) / smallBlockHours)}/hr`,
    },
    {
      key: 'night',
      title: 'Night · All Days (Per Hour)',
      sub: `All days · ${nightWindow} · choose any hours`,
      big: pricing.big?.nightPerHour,
      bigUnit: '/ HOUR',
      bigNote: `${money(Number(pricing.big?.nightPerHour || 0) * 3)} for 3 hrs`,
      small: pricing.small?.nightPerHour,
      smallUnit: '/ HOUR',
      smallNote: `${money(Number(pricing.small?.nightPerHour || 0) * 3)} for 3 hrs`,
    },
  ]

  const content = (
    <>
      {!compact ? (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="eyebrow">Live Rates</p>
              {open24 ? <span className="chip bg-brand-100 text-brand-900">Open 24 Hours</span> : null}
            </div>
            <h2 className="section-heading mt-1.5">{t('section.pricing')}</h2>
          </div>
          <Link href="/book" className="btn btn-primary btn-sm">
            Book at these rates
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : null}

      <div className={`space-y-3 sm:hidden ${compact ? 'mt-0' : 'mt-5'}`}>
        {rows.map((row) => (
          <div key={row.key} className="rounded-2xl border border-line bg-white p-4">
            <p className="text-[14.5px] font-semibold text-slate-900">{row.title}</p>
            <p className="mt-0.5 text-[12px] text-slate-500">{row.sub}</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-line pt-3">
              <div className="rounded-xl bg-paper px-3 py-2.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">{t('pricing.big')}</p>
                <p className="mt-1 font-stadium text-[1.4rem] leading-none text-slate-950 tabular">{money(row.big)}</p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">{row.bigUnit}</p>
                {row.bigNote ? <p className="mt-1 text-[11px] font-semibold text-brand-800 tabular">{row.bigNote}</p> : null}
              </div>
              <div className="rounded-xl bg-paper px-3 py-2.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500">{t('pricing.small')}</p>
                <p className="mt-1 font-stadium text-[1.4rem] leading-none text-slate-950 tabular">{money(row.small)}</p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">{row.smallUnit}</p>
                {row.smallNote ? <p className="mt-1 text-[11px] font-semibold text-brand-800 tabular">{row.smallNote}</p> : null}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className={`hidden overflow-hidden rounded-2xl border border-line bg-white sm:block ${compact ? 'mt-0' : 'mt-6'}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-paper text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                <th className="px-5 py-3.5">Slot</th>
                <th className="px-5 py-3.5 text-right">{t('pricing.big')}</th>
                <th className="px-5 py-3.5 text-right">{t('pricing.small')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.key} className="transition-colors hover:bg-slate-50/70">
                  <td className="px-5 py-4.5">
                    <p className="text-[14.5px] font-semibold text-slate-900">{row.title}</p>
                    <p className="mt-0.5 text-[12px] text-slate-500">{row.sub}</p>
                  </td>
                  <td className="px-5 py-4.5 text-right">
                    <p className="font-stadium text-[1.55rem] leading-none text-slate-950 tabular">
                      {money(row.big)}
                    </p>
                    <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                      {row.bigUnit}
                    </p>
                    {row.bigNote ? (
                      <p className="mt-1 text-[11.5px] font-semibold text-brand-800 tabular">
                        {row.bigNote}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-5 py-4.5 text-right">
                    <p className="font-stadium text-[1.55rem] leading-none text-slate-950 tabular">
                      {money(row.small)}
                    </p>
                    <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                      {row.smallUnit}
                    </p>
                    {row.smallNote ? (
                      <p className="mt-1 text-[11.5px] font-semibold text-brand-800 tabular">
                        {row.smallNote}
                      </p>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-3 text-[12px] text-slate-500">
        {t('pricing.liveNote')}
        {settings.payment?.mode === 'advance'
          ? ` · ${settings.payment.advanceType === 'fixed' ? money(settings.payment.advanceValue) : `${settings.payment.advanceValue}%`} booking amount${settings.payment.allowCustomerChoice !== false ? ' or full payment' : ''} payable online.`
          : ''}
      </p>
    </>
  )

  if (compact) return <section id="pricing">{content}</section>

  return (
    <section id="pricing" className="bg-white py-14 sm:py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">{content}</div>
    </section>
  )
}
