import { NextResponse } from 'next/server'

const DEFAULT_ALLOWED_ORIGINS = [
  'https://bpcgahmedabad.com',
  'https://www.bpcgahmedabad.com',
  ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3005', 'http://127.0.0.1:3005']),
]

function allowedOrigins() {
  return [...DEFAULT_ALLOWED_ORIGINS, process.env.FRONTEND_URL, ...(process.env.ALLOWED_ORIGINS || '').split(',')]
    .map((value) => String(value ?? '').trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

function isAllowedOrigin(origin) {
  if (!origin) return false
  const normalized = origin.trim().replace(/\/+$/, '')
  return allowedOrigins().includes(normalized)
}

function applyCors(response, origin) {
  if (!origin || !isAllowedOrigin(origin)) return response
  response.headers.set('Access-Control-Allow-Origin', origin)
  response.headers.set('Access-Control-Allow-Credentials', 'true')
  response.headers.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS')
  response.headers.set('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With')
  response.headers.set('Vary', 'Origin')
  return response
}

export function proxy(request) {
  const origin = request.headers.get('origin')
  if (request.method === 'OPTIONS') {
    const preflight = new NextResponse(null, { status: 204 })
    return applyCors(preflight, origin)
  }
  return applyCors(NextResponse.next(), origin)
}

export const config = {
  matcher: ['/api/:path*', '/uploads/:path*'],
}
