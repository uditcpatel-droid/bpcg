'use client'

import { useApp } from './AppProvider'
import { CameraIcon, PhoneIcon, WhatsAppIcon } from './Icons'

/** Floating contact controls anchored above mobile bottom nav. */
export default function FloatingActions() {
  const { settings } = useApp()
  const waNumber = settings.whatsappNumber || settings.phones?.[0] || ''
  const message = `Hi ${settings.shortName || 'BPCG'}, I want to book a cricket slot.`
  const waHref = waNumber
    ? `https://wa.me/${String(waNumber).replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
    : null

  return (
    <div className="no-print fixed bottom-20 right-4 z-40 flex flex-col gap-2.5 md:bottom-6 md:right-6">
      {settings.instagramHandle ? (
        <a
          href={`https://instagram.com/${settings.instagramHandle}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Instagram"
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white text-slate-700 shadow-md transition hover:-translate-y-0.5 hover:border-brand-300 hover:text-brand-900"
        >
          <CameraIcon className="h-[18px] w-[18px]" />
        </a>
      ) : null}
      {waHref ? (
        <a
          href={waHref}
          target="_blank"
          rel="noreferrer"
          aria-label="Chat on WhatsApp"
          className="grid h-12 w-12 place-items-center rounded-full bg-[#1f9d55] text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#198247]"
        >
          <WhatsAppIcon className="h-6 w-6" />
        </a>
      ) : null}
      {settings.phones?.[0] ? (
        <a
          href={`tel:${settings.phones[0]}`}
          aria-label="Call the ground office"
          className="grid h-11 w-11 place-items-center rounded-full border border-brand-900 bg-brand-800 text-white shadow-md transition hover:-translate-y-0.5 hover:bg-brand-900"
        >
          <PhoneIcon className="h-[18px] w-[18px]" />
        </a>
      ) : null}
    </div>
  )
}
