/* BPCG service worker: fast repeat visits, live prices always from the network. */
const VERSION = 'bpcg-v2'
const STATIC = `${VERSION}-static`
const SHELL = `${VERSION}-shell`

const SHELL_URLS = ['/', '/book', '/my-booking', '/manifest.webmanifest', '/logo.png', '/icons/favicon-32.png', '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)

  if (request.method !== 'GET') return
  // Never cache anything dynamic: availability, prices, bookings and admin data must be live.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/')) return
  if (url.origin !== self.location.origin) return

  // Images and icons: cache first.
  if (url.pathname.startsWith('/icons/') || /\.(svg|png|jpe?g|webp|woff2?)$/.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const hit = await caches.match(request)
        if (hit) return hit
        try {
          const response = await fetch(request)
          if (response.ok) {
            const copy = response.clone()
            caches.open(STATIC).then((cache) => cache.put(request, copy))
          }
          return response
        } catch {
          return new Response('offline', { status: 503, headers: { 'content-type': 'text/plain' } })
        }
      })(),
    )
    return
  }

  // Pages: network first, fall back to the cached copy when offline.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(SHELL).then((cache) => cache.put(request, copy))
        }
        return response
      })
      .catch(() => caches.match(request).then((hit) => hit || caches.match('/'))),
  )
})
