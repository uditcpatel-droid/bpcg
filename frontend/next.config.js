const defaultBackendUrl =
  process.env.NODE_ENV === 'production' || process.env.VERCEL
    ? 'https://bpcgahmedabad.com'
    : 'http://localhost:4000'

const backendUrl = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || defaultBackendUrl).replace(
  /\/+$/,
  '',
)

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${backendUrl}/uploads/:path*`,
      },
    ]
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/(.*)',
        headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }],
      },
    ]
  },
}

module.exports = nextConfig
