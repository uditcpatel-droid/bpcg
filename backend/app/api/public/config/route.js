import { getSettings, getPricing, listPhotos } from '@/lib/repo'
import { publicRazorpayConfig } from '@/lib/razorpay'
import { addDays, todayIST } from '@/lib/time'
import { ok } from '@/lib/http'

/** Everything the public site needs in one round trip. Prices always come from the database. */
export async function GET() {
  const [settings, pricing, photos] = await Promise.all([getSettings(), getPricing(), listPhotos()])
  const today = todayIST()
  return ok({
    today,
    maxDate: addDays(today, Number(settings.maxAdvanceDays || 60)),
    settings: {
      businessName: settings.businessName,
      shortName: settings.shortName,
      tagline: settings.tagline,
      phones: settings.phones,
      whatsappNumber: settings.whatsappNumber,
      instagramHandle: settings.instagramHandle,
      mapsUrl: settings.mapsUrl,
      mapsEmbedQuery: settings.mapsEmbedQuery,
      facilities: settings.facilities,
      grounds: settings.grounds,
      morningWindow: settings.morningWindow,
      nightWindow: settings.nightWindow,
      morningBlockHours: settings.morningBlockHours,
      slotLockMinutes: settings.slotLockMinutes,
      maxAdvanceDays: settings.maxAdvanceDays,
      announcement: settings.announcement,
      cancellationPolicy: settings.cancellationPolicy,
      payment: settings.payment,
      languages: settings.languages,
    },
    pricing,
    photos,
    razorpay: publicRazorpayConfig(),
  })
}
