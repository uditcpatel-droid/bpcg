import { readFileSync } from 'node:fs'
import path from 'node:path'
import { ImageResponse } from 'next/og'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

let cachedLogo = null
function getLogoDataUri() {
  if (!cachedLogo) {
    const file = readFileSync(path.join(process.cwd(), 'public', 'logo.png'))
    cachedLogo = `data:image/png;base64,${file.toString('base64')}`
  }
  return cachedLogo
}

/** Open Graph / WhatsApp preview image, rendered at request time with the BPCG logo. */
export function GET() {
  const logoSrc = getLogoDataUri()
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          background: 'linear-gradient(135deg, #166534 0%, #14532d 55%, #052e16 100%)',
          color: '#fff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <img
            src={logoSrc}
            width={88}
            height={88}
            alt="BPCG logo"
            style={{ borderRadius: '18px', background: '#021010' }}
          />
          <div style={{ fontSize: '30px', fontWeight: 700, color: '#bbf7d0' }}>
            BPCG · Bhadaj Patidar Cricket Ground
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ fontSize: '76px', lineHeight: 1.08, fontWeight: 800 }}>Book your cricket slot</div>
          <div style={{ fontSize: '76px', lineHeight: 1.08, fontWeight: 800 }}>in 60 seconds</div>
          <div style={{ fontSize: '34px', color: '#dcfce7', display: 'flex', gap: '28px' }}>
            <span>Big Ground 65m</span>
            <span>·</span>
            <span>Small Ground 52m</span>
            <span>·</span>
            <span>Floodlights</span>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '30px',
            color: '#86efac',
          }}
        >
          <span>Morning from Rs 3,000 · Night from Rs 2,000/hr</span>
          <span style={{ fontWeight: 700, color: '#fff' }}>Call 9157620242</span>
        </div>
      </div>
    ),
    { ...size, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } },
  )
}
