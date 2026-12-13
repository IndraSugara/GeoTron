/*
 * Service Worker GeoTron (Orang 4 — Offline-First)
 *
 * Strategi Network-First dengan precache manifest produksi + fallback CacheStorage
 * untuk asset & navigasi same-origin:
 * - Saat online  : selalu mengambil versi terbaru (aman untuk dev & production).
 * - Saat install : precache App Shell + seluruh bundle produksi dari
 *                  /precache-manifest.json agar aplikasi langsung siap offline
 *                  bahkan sejak kunjungan pertama.
 * - Saat offline : menyajikan aset & fallback navigasi SPA (/index.html) dari cache.
 */

const SHELL_CACHE = 'geotron-shell-v4'
const PRECACHE_URLS = ['/', '/index.html', '/favicon.svg', '/manifest.webmanifest']

async function precacheProductionManifest(cache) {
  try {
    const res = await fetch('/precache-manifest.json', { cache: 'no-store' })
    if (!res.ok) return
    const manifest = await res.json()
    const assets = Array.isArray(manifest?.assets)
      ? manifest.assets
      : Array.isArray(manifest)
        ? manifest
        : []

    await Promise.allSettled(
      assets.map(async (assetUrl) => {
        try {
          const response = await fetch(assetUrl, { cache: 'reload' })
          if (response.ok) {
            await cache.put(assetUrl, response)
          }
        } catch {
          // Abaikan aset opsional yang gagal di-precache
        }
      }),
    )
  } catch {
    // Pada mode vite dev, precache-manifest.json belum dibuat — runtime cache tetap bekerja.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'reload' })
            if (response.ok) {
              await cache.put(url, response)
            }
          } catch {
            // Abaikan bila offline saat install
          }
        }),
      )
      await precacheProductionManifest(cache)
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE)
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
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/@fs') ||
    url.pathname.startsWith('/__vite') ||
    url.pathname.includes('node_modules/.vite')
  ) {
    return false
  }
  return true
}

self.addEventListener('fetch', (event) => {
  if (!shouldHandleRequest(event.request)) return

  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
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

self.addEventListener('message', (event) => {
  const { type } = event.data ?? {}
  const replyPort = event.ports?.[0]
  const respond = (data) => {
    if (replyPort) replyPort.postMessage(data)
  }

  if (type === 'SKIP_WAITING') {
    self.skipWaiting()
    respond({ ok: true })
    return
  }

  if (type === 'GET_CACHE_STATS') {
    event.waitUntil(
      caches
        .open(SHELL_CACHE)
        .then((cache) => cache.keys())
        .then((keys) => respond({ ok: true, cacheName: SHELL_CACHE, count: keys.length }))
        .catch(() => respond({ ok: false, count: 0 })),
    )
    return
  }

  if (type === 'CLEAR_RUNTIME_CACHE') {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))))
        .then(() => respond({ ok: true }))
        .catch(() => respond({ ok: false })),
    )
  }
})

self.addEventListener('sync', (event) => {
  if (event.tag !== 'geotron-sync-areas') return
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        client.postMessage({ type: 'SW_TRIGGER_SYNC', trigger: 'background-sync' })
      }
    }),
  )
})
