'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

/** Service worker registration + "Add to Home Screen" install prompt. */
export default function PwaTools() {
  const pathname = usePathname()
  const [deferred, setDeferred] = useState(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const register = () =>
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* offline support is optional, never break the page */
      })
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
    return () => window.removeEventListener('load', register)
  }, [])

  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault()
      setDeferred(event)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (!deferred || dismissed || pathname?.startsWith('/admin')) return null

  return (
    <div className="no-print fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-line-strong bg-white p-3.5 shadow-xl md:bottom-6">
      <img
        src="/icons/icon-192.png"
        alt="BPCG logo"
        className="h-10 w-10 shrink-0 rounded-lg bg-[#021010] object-contain ring-1 ring-brand-950/10"
      />
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold text-brand-950">Install BPCG Cricket</p>
        <p className="truncate text-[12px] text-slate-500">Add to home screen for quick booking.</p>
      </div>
      <button
        type="button"
        className="compact bg-brand-800 text-white hover:bg-brand-900"
        onClick={async () => {
          deferred.prompt()
          await deferred.userChoice
          setDeferred(null)
        }}
      >
        Install
      </button>
      <button
        type="button"
        className="compact text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        onClick={() => setDismissed(true)}
      >
        Later
      </button>
    </div>
  )
}
