'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { translate, LANGUAGES } from '@/lib/i18n'
import { DEFAULT_PRICING, DEFAULT_SETTINGS, GROUND_LABELS } from '@/lib/defaults'

const AppContext = createContext(null)

const STORAGE_KEY = 'bpcg-lang'

export function AppProvider({ children }) {
  const [lang, setLang] = useState('en')
  const [site, setSite] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null
    if (saved && LANGUAGES.some((l) => l.code === saved)) setLang(saved)
  }, [])

  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = lang
  }, [lang])

  const load = useCallback(async () => {
    const res = await fetch('/api/public/config', { cache: 'no-store' })
    const data = await res.json()
    if (!data.ok) throw new Error(data.error ?? 'config failed')
    setSite(data)
    setError(null)
  }, [])

  useEffect(() => {
    load().catch((e) => setError(e.message))
  }, [load])

  const changeLang = useCallback((next) => {
    setLang(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* private mode */
    }
  }, [])

  const t = useCallback((key, replacements) => translate(lang, key, replacements), [lang])

  const value = useMemo(
    () => ({
      lang,
      languages: LANGUAGES,
      setLang: changeLang,
      t,
      site,
      today: site?.today ?? null,
      maxDate: site?.maxDate ?? null,
      settings: { ...DEFAULT_SETTINGS, ...(site?.settings ?? {}) },
      pricing: site?.pricing ?? DEFAULT_PRICING,
      photos: site?.photos ?? [],
      razorpay: site?.razorpay ?? null,
      groundLabel: (ground) => {
        const configured = (site?.settings?.grounds ?? []).find((g) => g.key === ground)
        if (configured?.label) {
          return configured.size ? `${configured.label} (${configured.size})` : configured.label
        }
        return GROUND_LABELS[ground] ?? ground
      },
      reload: load,
      error,
    }),
    [lang, t, site, changeLang, load, error],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}

export function useT() {
  return useApp().t
}

export const money = (amount) => `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`
