'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { AppProvider, useApp } from './AppProvider'
import FloatingActions from './FloatingActions'
import PwaTools from './PwaTools'
import { CalendarIcon, ClipboardIcon, HomeIcon, PhoneIcon } from './Icons'

function TopBanner() {
  const { settings } = useApp()
  const text =
    settings.announcement || 'BOOKING OPEN — MORNING BLOCKS AND NIGHT HOURS AVAILABLE'
  return (
    <div className="bg-brand-900 px-4 py-2 text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-white/95">
      {text}
    </div>
  )
}

function LanguageToggle() {
  const { lang, setLang, languages } = useApp()
  if (!languages || languages.length <= 1) return null
  const labels = { en: 'EN', hi: 'हिं', gu: 'ગુ' }
  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-full border border-line bg-slate-50 p-0.5"
      role="group"
      aria-label="Language"
    >
      {languages.map((item) => {
        const active = lang === item.code
        return (
          <button
            key={item.code}
            type="button"
            title={item.label}
            onClick={() => setLang(item.code)}
            aria-pressed={active}
            className={`rounded-full px-2 py-1 text-[11px] font-semibold leading-none transition-colors ${
              active
                ? 'bg-brand-800 text-white'
                : 'text-slate-600 hover:bg-white hover:text-brand-900'
            }`}
          >
            {labels[item.code] || item.label}
          </button>
        )
      })}
    </div>
  )
}

function Header({ isAdmin }) {
  const { settings, t } = useApp()
  const pathname = usePathname()
  const linkCls = (href, exact = false) => {
    const on = exact ? pathname === href : pathname?.startsWith(href)
    return `whitespace-nowrap px-2.5 py-1.5 text-[13.5px] font-medium transition-colors ${
      on ? 'font-semibold text-brand-900' : 'text-slate-600 hover:text-brand-900'
    }`
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur-md">
      {!isAdmin && pathname === '/' ? <TopBanner /> : null}
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2.5 px-4 sm:gap-3 sm:px-6">
        <Link href="/" className="flex min-w-0 shrink items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#021010] ring-1 ring-brand-950/15">
            <img src="/logo.png" alt="BPCG logo" className="h-full w-full object-contain" />
          </span>
          <span className="min-w-0 leading-none">
            <span className="block truncate text-[14px] font-bold tracking-[0.02em] text-slate-950">
              {settings.shortName || 'BPCG'}
            </span>
            <span className="mt-1 hidden truncate text-[9.5px] font-semibold uppercase tracking-[0.11em] text-slate-500 xl:block">
              {settings.businessName || 'Bhadaj Patidar Cricket Ground'}
            </span>
          </span>
        </Link>

        <nav className="mx-auto hidden items-center gap-3 lg:flex lg:gap-5" aria-label="Primary">
          <Link href="/#grounds" className={linkCls('/#grounds', true)}>
            Grounds
          </Link>
          <Link href="/#pricing" className={linkCls('/#pricing', true)}>
            Pricing
          </Link>
          <Link
            href="/my-booking"
            className={linkCls('/my-booking')}
            aria-current={pathname?.startsWith('/my-booking') ? 'page' : undefined}
          >
            {t('nav.check')}
          </Link>
        </nav>

        <div className="ml-auto hidden shrink-0 items-center gap-2 sm:flex">
          <LanguageToggle />
          {settings.phones?.[0] ? (
            <a href={`tel:${settings.phones[0]}`} className="btn btn-outline btn-sm whitespace-nowrap">
              <PhoneIcon className="h-3.5 w-3.5" />
              {t('nav.call')}
            </a>
          ) : null}
          <Link href="/book" className="btn btn-primary btn-sm whitespace-nowrap">
            {t('hero.bookNow')}
          </Link>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2 sm:hidden">
          <LanguageToggle />
        </div>
      </div>
    </header>
  )
}

function BottomNav() {
  const { t } = useApp()
  const pathname = usePathname()
  const items = [
    { href: '/', label: t('nav.home'), Icon: HomeIcon },
    { href: '/book', label: t('nav.book'), Icon: CalendarIcon },
    { href: '/my-booking', label: t('nav.check'), Icon: ClipboardIcon },
  ]
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/98 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      aria-label="Mobile"
    >
      <div className="mx-auto flex max-w-md items-stretch justify-around">
        {items.map((item) => {
          const on = item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={on ? 'page' : undefined}
              className={`relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition-colors ${
                on ? 'text-brand-800' : 'text-slate-500'
              }`}
            >
              <span
                className={`absolute top-0 h-[2.5px] w-10 rounded-b-full ${
                  on ? 'bg-brand-800' : 'bg-transparent'
                }`}
              />
              <item.Icon className={`h-[18px] w-[18px] ${on ? 'text-brand-800' : 'text-slate-500'}`} />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

function Footer() {
  const { settings, t } = useApp()
  const waNumber = String(settings.whatsappNumber || settings.phones?.[0] || '').replace(/\D/g, '')
  return (
    <footer className="border-t border-line bg-paper text-slate-600">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.6fr_0.7fr_0.7fr]">
        <div className="max-w-xs">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#021010] ring-1 ring-brand-950/15">
              <img src="/logo.png" alt="BPCG logo" className="h-full w-full object-contain" />
            </span>
            <span className="text-[14px] font-bold tracking-[0.02em] text-slate-950">
              {settings.shortName || 'BPCG'}
            </span>
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-slate-500">
            {settings.tagline || 'Two turf wickets in Bhadaj, Ahmedabad. Floodlit night cricket, morning blocks and easy online booking.'}
          </p>
        </div>

        <div>
          <h4 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Explore
          </h4>
          <ul className="mt-3.5 space-y-2 text-[13px] font-medium text-slate-600">
            <li>
              <Link href="/book" className="transition-colors hover:text-brand-900">
                Book a slot
              </Link>
            </li>
            <li>
              <Link href="/my-booking" className="transition-colors hover:text-brand-900">
                {t('nav.check')}
              </Link>
            </li>
            <li>
              <Link href="/#pricing" className="transition-colors hover:text-brand-900">
                Pricing
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Reach us
          </h4>
          <ul className="mt-3.5 space-y-2 text-[13px] font-medium text-slate-600">
            {settings.phones?.[0] ? (
              <li>
                <a
                  href={`tel:${settings.phones[0]}`}
                  className="inline-flex items-center gap-2 tabular transition-colors hover:text-brand-900"
                >
                  <PhoneIcon className="h-3.5 w-3.5 text-slate-400" />
                  {settings.phones[0]}
                </a>
              </li>
            ) : null}
            {waNumber ? (
              <li>
                <a
                  href={`https://wa.me/${waNumber}`}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors hover:text-brand-900"
                >
                  WhatsApp
                </a>
              </li>
            ) : null}
            {settings.mapsUrl ? (
              <li>
                <a
                  href={settings.mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors hover:text-brand-900"
                >
                  Google Maps
                </a>
              </li>
            ) : null}
          </ul>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-[12px] text-slate-500 sm:px-6">
          <p>
            © {new Date().getFullYear()} {settings.businessName || 'Bhadaj Patidar Cricket Ground'}
          </p>
          <Link href="/admin" className="font-medium text-slate-500 transition-colors hover:text-brand-900">
            Owner login
          </Link>
        </div>
      </div>
    </footer>
  )
}

function ShellBody({ children }) {
  const pathname = usePathname()
  const { lang } = useApp()
  const isAdmin = pathname?.startsWith('/admin')
  const isIndic = lang === 'hi' || lang === 'gu'
  return (
    <div className={`flex min-h-dvh flex-col ${isIndic ? 'lang-indic' : ''}`}>
      <Header isAdmin={isAdmin} />
      <main className={`flex-1 ${isAdmin ? 'bg-paper' : 'pb-20 lg:pb-0'}`}>{children}</main>
      {!isAdmin ? <Footer /> : null}
      {!isAdmin ? <BottomNav /> : null}
      {!isAdmin ? <FloatingActions /> : null}
      <PwaTools />
    </div>
  )
}

export default function AppShell({ children }) {
  return (
    <AppProvider>
      <ShellBody>{children}</ShellBody>
    </AppProvider>
  )
}
