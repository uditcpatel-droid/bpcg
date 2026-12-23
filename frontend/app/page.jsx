'use client'

import Link from 'next/link'
import { useApp } from '@/components/AppProvider'
import Gallery from '@/components/Gallery'
import PricingTable from '@/components/PricingTable'
import { prettyTime } from '@/lib/time'
import {
  ArmchairIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckCircleIcon,
  ClockIcon,
  DropletIcon,
  LightbulbIcon,
  MapPinIcon,
  PhoneIcon,
  TrophyIcon,
  WhatsAppIcon,
} from '@/components/Icons'

const FACILITY_ICONS = {
  floodlights: LightbulbIcon,
  seating: ArmchairIcon,
  water: DropletIcon,
  equipment: TrophyIcon,
}

const GROUND_IMAGES = {
  big: '/photos/pitch-view.png',
  small: '/photos/floodlights-night.png',
}

function shortClock(hhmm) {
  if (!hhmm) return ''
  if (hhmm === '24:00') return '12 AM'
  return prettyTime(hhmm).replace(':00', '')
}

function splitHeroTitle(raw) {
  const clean = String(raw || 'Two grounds. Floodlit nights.').trim()
  const idx = clean.indexOf('.')
  if (idx !== -1 && idx < clean.length - 1) {
    return [clean.slice(0, idx + 1).trim(), clean.slice(idx + 1).trim()]
  }
  return [clean, '']
}

function Hero() {
  const { settings, t } = useApp()
  const grounds = settings.grounds ?? []
  const morning = `${shortClock(settings.morningWindow?.start)} – ${shortClock(settings.morningWindow?.end)}`
  const night = `${shortClock(settings.nightWindow?.start)} – ${shortClock(settings.nightWindow?.end)}`
  const phone = settings.phones?.[0]
  const [line1, line2] = splitHeroTitle(t('hero.title'))

  const stats = [
    ...grounds.map((ground) => ({ value: (ground.size || '—').toUpperCase(), label: ground.label })),
    { value: String(grounds.length || 2), label: t('hero.wickets') },
    { value: t('hero.lightsValue'), label: t('hero.lights') },
  ]

  return (
    <section className="relative overflow-hidden bg-brand-950 text-white">
      {/* Real ground photograph under deep stadium-green editorial gradient */}
      <img
        src="/photos/floodlights-night.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55"
      />
      <div className="hero-pitch pointer-events-none absolute inset-0" />

      <div className="relative mx-auto max-w-6xl px-4 pb-12 pt-14 sm:px-6 md:pb-16 md:pt-20">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/90 backdrop-blur-sm">
          <MapPinIcon className="h-3.5 w-3.5 text-lime" />
          {t('hero.place')}
        </span>

        <h1 className="font-stadium mt-5 max-w-3xl text-[clamp(2.85rem,6.6vw,5.1rem)] leading-[0.96] text-white">
          <span className="block">{line1}</span>
          {line2 ? <span className="block text-lime">{line2}</span> : null}
        </h1>

        <p className="mt-5 max-w-lg text-[15px] leading-[1.6] text-white/82 md:text-[15.5px]">
          {t('hero.subtitle')}
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link href="/book" className="btn btn-lime btn-lg">
            {t('hero.bookNow')}
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
          <Link href="/my-booking" className="btn btn-outline-light btn-lg">
            {t('check.title')}
          </Link>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-white/80">
          <span className="inline-flex items-center gap-1.5 tabular">
            <ClockIcon className="h-4 w-4 text-lime" />
            {morning} {t('book.morning').toLowerCase()} · {night} {t('book.night').toLowerCase()}
          </span>
          {phone ? (
            <a
              href={`tel:${phone}`}
              className="inline-flex items-center gap-1.5 tabular text-white/90 transition-colors hover:text-lime"
            >
              <PhoneIcon className="h-3.5 w-3.5 text-lime" />
              {phone}
            </a>
          ) : null}
        </div>

        {/* Translucent 4-column stadium stat bar */}
        <div className="mt-10 grid grid-cols-2 divide-x divide-y divide-white/12 overflow-hidden rounded-xl border border-white/15 bg-black/22 backdrop-blur-sm md:grid-cols-4 md:divide-y-0">
          {stats.map((stat) => (
            <div key={stat.label} className="px-5 py-4">
              <p className="font-stadium text-[1.75rem] leading-none text-white tabular md:text-[2rem]">
                {stat.value}
              </p>
              <p className="mt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/65">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Grounds() {
  const { settings, t } = useApp()
  return (
    <section id="grounds" className="bg-paper py-14 sm:py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <p className="eyebrow">Pick your pitch</p>
        <h2 className="section-heading mt-1.5 max-w-md">{t('section.groundsLead')}</h2>

        <div className="mt-7 grid gap-5 md:grid-cols-2">
          {(settings.grounds ?? []).map((ground) => {
            const img = GROUND_IMAGES[ground.key] || '/photos/pitch-view.png'
            return (
              <Link
                key={ground.key}
                href={`/book?ground=${ground.key}`}
                className="card card-lift group flex flex-col overflow-hidden"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-brand-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img}
                    alt={ground.label}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-900 shadow-sm">
                    {ground.size} {t('ground.boundary')}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <h3 className="text-[18px] font-bold tracking-[-0.015em] text-slate-950">
                    {ground.label}
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-500">
                    {ground.note}
                  </p>
                  <span className="mt-5 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-800 transition-colors group-hover:text-brand-600">
                    Check availability
                    <ArrowUpRightIcon className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function Facilities() {
  const { settings, t } = useApp()
  const items = settings.facilities ?? []
  if (!items.length) return null
  return (
    <section className="border-y border-line bg-white py-9">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-4 sm:px-6">
        <div>
          <p className="eyebrow">On the ground</p>
          <h2 className="font-stadium mt-1 text-[1.6rem] leading-none text-slate-950 sm:text-[1.8rem]">
            {t('section.facilities')}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {items.map((facility) => {
            const Icon = FACILITY_ICONS[facility.key] ?? CheckCircleIcon
            return (
              <span
                key={facility.key}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-2 text-[13px] font-medium text-slate-800"
              >
                <Icon className="h-4 w-4 text-brand-700" />
                {facility.label}
              </span>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function CtaBanner() {
  const { settings, t } = useApp()
  const phones = settings.phones ?? []
  const waNumber = String(settings.whatsappNumber || phones[0] || '').replace(/\D/g, '')
  const waHref = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`Hi ${settings.shortName || 'BPCG'}, I want to book a cricket slot.`)}`
    : null

  return (
    <section id="location" className="bg-white pb-16 pt-4 sm:pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="cta-banner relative overflow-hidden rounded-[22px] px-7 py-10 text-white sm:px-10 sm:py-12 md:px-12">
          <div className="relative max-w-xl">
            <p className="eyebrow text-white/60">{t('hero.place')}</p>
            <h2 className="font-stadium mt-2 text-[clamp(2rem,4.2vw,3rem)] leading-[0.98] text-white">
              Your next match starts here
            </h2>
            <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-white/78">
              Call us for tournaments and long bookings. For regular slots, book online and pay your advance in a couple of taps.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link href="/book" className="btn btn-lime btn-sm px-5">
                {t('hero.bookNow')}
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
              {waHref ? (
                <a href={waHref} target="_blank" rel="noreferrer" className="btn btn-outline-light btn-sm px-4">
                  <WhatsAppIcon className="h-3.5 w-3.5" />
                  {t('nav.whatsapp')}
                </a>
              ) : null}
              {settings.mapsUrl ? (
                <a href={settings.mapsUrl} target="_blank" rel="noreferrer" className="btn btn-outline-light btn-sm px-4">
                  <MapPinIcon className="h-3.5 w-3.5" />
                  Directions
                </a>
              ) : null}
            </div>
          </div>

          {phones.length ? (
            <div className="relative mt-8 grid gap-4 border-t border-white/12 pt-6 sm:grid-cols-2 md:grid-cols-3">
              {phones.map((phone) => (
                <a
                  key={phone}
                  href={`tel:${phone}`}
                  className="group flex items-center gap-3 text-white transition-opacity hover:opacity-90"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/15 bg-white/8">
                    <PhoneIcon className="h-4 w-4 text-lime" />
                  </span>
                  <span className="leading-tight">
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-white/55">
                      Call
                    </span>
                    <span className="mt-0.5 block text-[14px] font-semibold tabular text-white group-hover:text-lime">
                      {phone}
                    </span>
                  </span>
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}

export default function HomePage() {
  return (
    <div>
      <Hero />
      <Gallery />
      <Grounds />
      <Facilities />
      <PricingTable />
      <CtaBanner />
    </div>
  )
}
