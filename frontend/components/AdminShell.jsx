'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { adminFetch, adminGet, adminSend } from '@/lib/adminClient'
import {
  BanIcon,
  BellIcon,
  CalendarIcon,
  ClipboardIcon,
  DashboardIcon,
  DownloadIcon,
  ExternalLinkIcon,
  ImageIcon,
  RupeeIcon,
  SettingsIcon,
} from './Icons'

const NAV = [
  { href: '/admin', label: 'Dashboard', Icon: DashboardIcon },
  { href: '/admin/bookings', label: 'Bookings', Icon: ClipboardIcon },
  { href: '/admin/calendar', label: 'Calendar', Icon: CalendarIcon },
  { href: '/admin/pricing', label: 'Pricing', Icon: RupeeIcon },
  { href: '/admin/blocked', label: 'Blocked slots', Icon: BanIcon },
  { href: '/admin/content', label: 'Content & photos', Icon: ImageIcon },
  { href: '/admin/settings', label: 'Payment & alerts', Icon: SettingsIcon },
  { href: '/admin/export', label: 'Excel export', Icon: DownloadIcon },
]

function LoginForm({ onSignedIn }) {
  const [password, setPassword] = useState('')
  const [otp, setOtp] = useState('')
  const [stage, setStage] = useState('password')
  const [hint, setHint] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const payload = stage === 'otp' ? { otp } : { password }
      const data = await adminSend('/api/admin/login', 'POST', payload)
      if (data.otpRequired) {
        setStage('otp')
        setHint(data.hint || 'Enter the code sent to the owner.')
        return
      }
      if (data.warning) setHint(data.warning)
      onSignedIn()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="px-4 py-16">
      <form onSubmit={submit} className="card mx-auto w-full max-w-sm space-y-5 p-7">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="BPCG logo"
            className="h-11 w-11 shrink-0 rounded-lg bg-[#021010] object-contain ring-1 ring-brand-950/15"
          />
          <div>
            <p className="eyebrow text-[10px]">Owner Portal</p>
            <h1 className="text-[19px] font-bold tracking-tight text-slate-950">BPCG Admin</h1>
          </div>
        </div>
        <p className="text-[13.5px] leading-relaxed text-slate-600">
          Sign in to manage bookings, pricing and content. Password comes from the <code>ADMIN_PASSWORD</code> environment
          variable.
        </p>
        {stage === 'password' ? (
          <div>
            <label htmlFor="admin-password" className="mb-1.5 block">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        ) : (
          <div>
            <label htmlFor="admin-otp" className="mb-1.5 block">
              Verification code
            </label>
            <input
              id="admin-otp"
              inputMode="numeric"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            />
            {hint ? <p className="mt-1.5 text-[12px] text-slate-500">{hint}</p> : null}
          </div>
        )}
        {error ? <p className="field-error">{error}</p> : null}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? 'Checking…' : 'Sign in'}
        </button>
        <Link href="/" className="block text-center text-[12.5px] font-semibold text-slate-500 hover:text-brand-900">
          ← Back to the booking site
        </Link>
      </form>
    </div>
  )
}

function NotificationBell({ signedIn }) {
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [pushOn, setPushOn] = useState(false)
  const since = useRef(Date.now() - 5 * 60000)
  const firstLoad = useRef(true)

  const poll = useCallback(async () => {
    if (!signedIn) return
    try {
      const data = await adminGet(`/api/admin/notifications?since=${since.current}`)
      if (!data.notifications.length) return
      since.current = Math.max(since.current, ...data.notifications.map((n) => n.createdAt))
      setItems((prev) => [...data.notifications, ...prev].slice(0, 30))
      const wasFirstLoad = firstLoad.current
      firstLoad.current = false
      if (data.unread && typeof window !== 'undefined' && !wasFirstLoad) {
        data.notifications
          .filter((n) => !n.read)
          .slice(0, 3)
          .forEach((n) => {
            try {
              new Notification(`BPCG: ${n.title}`, { body: n.body, tag: n.id, icon: '/icons/icon-192.png' })
            } catch {
              /* permission not granted yet */
            }
          })
      }
    } catch {
      /* silent */
    }
  }, [signedIn])

  useEffect(() => {
    if (!signedIn) return
    poll()
    const id = setInterval(poll, 20000)
    return () => clearInterval(id)
  }, [signedIn, poll])

  const unread = items.filter((n) => !n.read).length

  async function enablePush() {
    if (!('Notification' in window)) return
    const permission = await Notification.requestPermission()
    setPushOn(permission === 'granted')
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Notifications"
        className="compact relative h-9 w-9 border border-line bg-white text-slate-700 hover:border-brand-400 hover:text-brand-900"
        onClick={() => setOpen((v) => !v)}
      >
        <BellIcon className="h-4 w-4" />
        {unread ? (
          <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="fixed inset-x-3 top-20 z-50 rounded-2xl border border-line-strong bg-white p-3.5 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[320px]">
          <div className="flex items-center gap-2 border-b border-line pb-2.5">
            <p className="text-[13.5px] font-bold text-slate-950">Live alerts</p>
            <button
              type="button"
              className="compact ml-auto bg-slate-100 text-[12px] text-slate-700 hover:bg-slate-200"
              onClick={async () => {
                await adminSend('/api/admin/notifications', 'POST', { markAllRead: true })
                setItems((prev) => prev.map((n) => ({ ...n, read: true })))
              }}
            >
              Mark read
            </button>
          </div>
          {!pushOn ? (
            <button
              type="button"
              className="compact mt-2.5 w-full border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
              onClick={enablePush}
            >
              Enable browser notifications
            </button>
          ) : null}
          <ul className="mt-2.5 max-h-72 space-y-2 overflow-y-auto">
            {items.length === 0 ? <li className="py-4 text-center text-[12.5px] text-slate-500">No new alerts.</li> : null}
            {items.map((item) => (
              <li key={item.id} className="rounded-xl border border-line bg-paper p-2.5">
                <p className="text-[12.5px] font-semibold text-slate-900">{item.title}</p>
                <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-[12px] text-slate-600">{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

export default function AdminShell({ children }) {
  const pathname = usePathname()
  const router = useRouter()
  const [state, setState] = useState('checking')

  const check = useCallback(async () => {
    try {
      const data = await adminGet('/api/admin/login')
      setState(data.signedIn ? 'in' : 'out')
    } catch {
      setState('out')
    }
  }, [])

  useEffect(() => {
    check()
  }, [check])

  const title = useMemo(() => NAV.find((n) => n.href === pathname)?.label ?? 'Admin', [pathname])

  if (state === 'checking') {
    return (
      <div className="grid min-h-[60vh] place-items-center text-[14px] font-medium text-slate-500">
        Loading admin…
      </div>
    )
  }
  if (state === 'out') {
    return <LoginForm onSignedIn={() => setState('in')} />
  }

  async function signOut() {
    await adminFetch('/api/admin/login', { method: 'DELETE' })
    setState('out')
    router.push('/admin')
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-3 py-4 sm:gap-5 sm:px-5 sm:py-6 lg:flex-row lg:gap-7 lg:px-6">
      <aside className="lg:w-56 lg:shrink-0">
        <nav
          aria-label="Admin sections"
          className="hide-scrollbar flex gap-1.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0 lg:flex lg:flex-col lg:gap-1"
        >
          {NAV.map((item) => {
            const active = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-medium transition-colors sm:min-w-0 sm:shrink sm:px-2.5 lg:gap-2.5 lg:px-3 lg:py-2.5 lg:text-[13.5px] ${
                  active
                    ? 'bg-brand-800 font-semibold text-white shadow-xs'
                    : 'border border-line bg-white text-slate-700 hover:border-brand-300 hover:text-brand-900 lg:border-transparent lg:bg-transparent lg:hover:bg-white'
                }`}
              >
                <item.Icon className={`h-4 w-4 shrink-0 ${active ? 'text-lime' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            )
          })}
        </nav>
        <div className="mt-4 hidden rounded-xl border border-line bg-white p-3.5 text-[12px] leading-relaxed text-slate-500 lg:block">
          <p className="font-semibold text-slate-900">{title}</p>
          <p className="mt-1">Changes to pricing and settings take effect immediately on the public site.</p>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="mb-4 flex flex-wrap items-center gap-2.5 border-b border-line pb-3.5 sm:mb-5 sm:gap-3 sm:pb-4">
          <h1 className="page-heading min-w-0 flex-1">{title}</h1>
          <div className="flex shrink-0 items-center gap-2">
            <NotificationBell signedIn={state === 'in'} />
            <Link
              href="/"
              className="compact border border-line bg-white text-slate-700 hover:border-brand-400 hover:text-brand-900"
              target="_blank"
            >
              <span className="hidden sm:inline">View site</span>
              <ExternalLinkIcon className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              className="compact border border-line bg-slate-100 text-slate-700 hover:bg-slate-200"
              onClick={signOut}
            >
              Sign out
            </button>
          </div>
        </header>
        {children}
      </div>
    </div>
  )
}
