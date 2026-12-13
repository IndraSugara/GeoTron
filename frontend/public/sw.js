/*
 * Service Worker GeoTron (Orang 4 — Offline-First)
 *
 * Strategi Network-First dengan fallback CacheStorage untuk asset & navigasi
 * same-origin agar aplikasi tetap dapat dibuka ulang saat offline, sementara
 * saat online selalu mengambil versi terbaru (aman untuk dev & production).
 */

const CACHE_NAME = 'geotron-shell-v1'
const PRECACHE_URLS = ['/', '/index.html', '/favicon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

function shouldHandleRequest(request) {
  if (request.method !== 'GET') return false
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return false
  // Jangan intercept endpoint HMR internal Vite saat mode development.
  if (url.pathname.startsWith('/@vite') || url.pathname.startsWith('/@react-refresh')) {
    return false
  }
  return true
}

self.addEventListener('fetch', (event) => {
  if (!shouldHandleRequest(event.request)) return

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      try {
        const networkResponse = await fetch(event.request)
        if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
          cache.put(event.request, networkResponse.clone()).catch(() => undefined)
        }
        return networkResponse
      } catch {
        const cached = await cache.match(event.request)
        if (cached) return cached
        if (event.request.mode === 'navigate') {
          const shell = (await cache.match('/index.html')) || (await cache.match('/'))
          if (shell) return shell
        }
        return new Response('Offline — aset belum tersimpan di cache.', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        })
      }
    })(),
  )
})
