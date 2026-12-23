import './globals.css'
import AppShell from '@/components/AppShell'

function resolveSiteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return process.env.NODE_ENV === 'production' ? 'https://bpcgahmedabad.com' : 'http://localhost:3005'
}

export const metadata = {
  metadataBase: new URL(resolveSiteUrl()),
  title: {
    default: 'BPCG Bhadaj Patidar Cricket Ground – Book cricket slots online',
    template: '%s | BPCG Cricket Ground',
  },
  description:
    'Book the Big Ground (65m) or Small Ground (52m) at Bhadaj Patidar Cricket Ground. Floodlights, seating, drinking water and cricket equipment. Instant online booking with UPI, card and netbanking – no login needed.',
  keywords: [
    'cricket ground booking',
    'bhadaj patidar cricket ground',
    'cricket net booking ahmedabad',
    'turf ground rent',
    'floodlight cricket ground',
    'BPCG',
  ],
  openGraph: {
    type: 'website',
    siteName: 'BPCG – Bhadaj Patidar Cricket Ground',
    title: 'BPCG Bhadaj Patidar Cricket Ground – book your slot in 60 seconds',
    description:
      'Two premium cricket grounds with floodlights. Pick a date, choose a slot, pay advance online. Call 9157620242 / 9825796802.',
    images: [{ url: '/og-cover.png', width: 1200, height: 630, alt: 'BPCG cricket ground' }],
    locale: 'en_IN',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BPCG Bhadaj Patidar Cricket Ground',
    description: 'Book cricket slots online – big and small ground, floodlights till midnight.',
    images: ['/og-cover.png'],
  },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/icons/favicon-32.png'],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
}

export const viewport = {
  themeColor: '#1b5230',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@type': 'SportsActivityLocation',
  name: 'BPCG – Bhadaj Patidar Cricket Ground',
  logo: '/logo.png',
  image: '/logo.png',
  description:
    'Cricket ground rental with two turfs (65m and 52m), floodlights, seating, drinking water and cricket equipment. Online slot booking.',
  telephone: '+919157620242, +919825796802',
  address: { '@type': 'PostalAddress', addressLocality: 'Bhadaj, Ahmedabad', addressRegion: 'Gujarat', addressCountry: 'IN' },
  openingHours: 'Mo-Su 06:00-24:00',
  priceRange: '₹3000 - ₹18000',
  // No aggregateRating on purpose: Google penalises invented review scores. Add a real
  // AggregateRating object here once the ground has published reviews.
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;500;600;700&family=Noto+Sans+Gujarati:wght@400;500;600;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
      </head>
      <body className="antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
