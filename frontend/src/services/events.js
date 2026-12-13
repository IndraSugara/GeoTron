/**
 * Akses data kejadian geologi lewat backend internal (Orang 1), yang
 * bersumber dari MAGMA Open API v2. Frontend TIDAK memanggil MAGMA
 * langsung dan tidak memegang kredensial MAGMA.
 *
 * KONTRAK BACKEND INTERNAL (sudah aktif — disepakati dengan Orang 1):
 * - GET {BASE}/events
 *   Parameter opsional (AND, hanya dikirim bila dipakai):
 *     event_type (eruption|ground_movement|earthquake), search, code,
 *     start_date, end_date, province_id, city_id, page.
 *   Respons: { data: [...], meta: { source, fetched_at,
 *     cache: hit|miss|stale, upstream_pages, has_more } }
 *   Item backend (id namespaced, mis. "eruption:<source-id>"):
 *     id, title, event_type, latitude, longitude, official_status
 *     (bisa null — jangan mengarang status), description, location,
 *     event_time, source, source_url, source_updated_at, fetched_at,
 *     source_data (payload MAGMA asli untuk detail).
 * - GET {BASE}/events/{id}  -> detail satu kejadian (id namespaced).
 *
 * Normalizer di bawah membaca field backend tersebut secara utama dan
 * tetap mendukung bentuk MAGMA asli (VEN/gempa/gerakan tanah) melalui
 * fallback, termasuk source_data pada item backend.
 */

import { ApiError, getJson } from './apiClient.js'

function matchesOfflineFilters(rawItem, filters = {}) {
  const event = normalizeEvent(rawItem)
  if (!event) return false
  if (filters.event_type && event.domain !== filters.event_type) return false
  if (filters.search) {
    const q = String(filters.search).trim().toLowerCase()
    const hay = [
      event.title,
      event.description,
      event.lokasi,
      event.volcanoName,
      event.domainLabel,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    if (!hay.includes(q)) return false
  }
  const day = typeof event.occurredAt === 'string' ? event.occurredAt.slice(0, 10) : null
  if (filters.start_date && (!day || day < filters.start_date)) return false
  if (filters.end_date && (!day || day > filters.end_date)) return false
  return true
}

function isOfflineFallbackError(err) {
  if (!(err instanceof ApiError)) return false
  if (err.status === 0 || err.status === 503) return true
  return typeof navigator !== 'undefined' && !navigator.onLine
}

export async function fetchEvents(filters = {}, { signal } = {}) {
  try {
    const response = await getJson('/events', { params: filters, signal })
    const items = extractEventList(response)
    if (items.length > 0 && typeof window !== 'undefined' && window.geotronOffline?.cacheOfflineEvents) {
      window.geotronOffline.cacheOfflineEvents(items).catch(() => {})
    }
    return response
  } catch (err) {
    if (isOfflineFallbackError(err) && typeof window !== 'undefined' && window.geotronOffline?.getAllOfflineEvents) {
      const offlineItems = await window.geotronOffline.getAllOfflineEvents()
      if (offlineItems.length > 0) {
        const filtered = offlineItems.filter((item) => matchesOfflineFilters(item, filters))
        const lastSync = await window.geotronOffline.getLastSyncTime?.().catch(() => null)
        return {
          data: filtered,
          meta: {
            source: 'MAGMA (Penyimpanan Offline)',
            fetched_at: lastSync ?? new Date().toISOString(),
            cache: 'offline',
            returned: filtered.length,
            has_more: false,
          },
        }
      }
    }
    throw err
  }
}

export async function fetchEventDetail(eventId, { signal } = {}) {
  try {
    const response = await getJson(`/events/${encodeURIComponent(eventId)}`, { signal })
    const detail = response?.data ?? response
    if (detail?.id && typeof window !== 'undefined' && window.geotronOffline?.saveOfflineEvent) {
      window.geotronOffline.saveOfflineEvent(detail).catch(() => {})
    }
    return response
  } catch (err) {
    if (isOfflineFallbackError(err) && typeof window !== 'undefined' && window.geotronOffline?.getOfflineEventById) {
      const hit = await window.geotronOffline.getOfflineEventById(eventId)
      if (hit) {
        return {
          data: hit,
          meta: {
            source: 'MAGMA (Penyimpanan Offline)',
            fetched_at: hit.fetched_at ?? hit._cachedAt ?? null,
            cache: 'offline',
          },
        }
      }
    }
    throw err
  }
}

/* ------------------------------ Pemetaan ------------------------------ */

const TYPE_LABELS = {
  eruption: 'Letusan Gunung Api',
  gunungapi: 'Letusan Gunung Api',
  earthquake: 'Gempa Bumi',
  gempa: 'Gempa Bumi',
  ground_movement: 'Gerakan Tanah',
  gerakan_tanah: 'Gerakan Tanah',
}

function pickFrom(sources, keys) {
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue
    for (const key of keys) {
      const value = source[key]
      if (value !== undefined && value !== null && value !== '') return value
    }
  }
  return null
}

/** Respons daftar backend/MAGMA: {data:[...], meta} atau array polos. */
export function extractEventList(response) {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.data)) return response.data
  if (Array.isArray(response?.events)) return response.events
  return []
}

/** Metadata backend: fetched_at (waktu ambil data), cache, has_more, dll. */
export function extractEventMeta(response) {
  const meta = response?.meta
  return meta && typeof meta === 'object' ? meta : null
}

/** Respons detail MAGMA membungkus payload: {data} atau {data:{laporan}}. */
export function unwrapDetail(response) {
  const data = response?.data ?? response
  if (data && typeof data === 'object' && data.laporan) return data.laporan
  return data
}

function detectDomain(...sources) {
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue
    if (source.event_type || source.domain) return source.event_type ?? source.domain
    if (source.magnitude !== undefined && source.magnitude !== null) return 'earthquake'
    if (source.nama_gunung_api || source.code_ga || source.gunung_api)
      return 'eruption'
    if (source.kerentanan !== undefined) return 'ground_movement'
    if (source.provinsi && source.kelurahan !== undefined) return 'ground_movement'
  }
  return null
}

/**
 * Satu item respons -> bentuk internal frontend.
 * Field internal: id, domain, domainLabel, title, category, occurredAt,
 * updatedAt (waktu pembaruan SUMBER), fetchedAt (waktu ambil data backend),
 * latitude, longitude, magnitude, kedalaman, lokasi, kotaTerdekat,
 * volcanoName, officialStatus, activityLevel, photoUrl, sourceUrl,
 * sourceName, description, raw (payload MAGMA asli bila ada).
 *
 * Null berarti tidak tersedia; UI menampilkannya sebagai '-' dan tidak
 * mengarang pengganti. Koordinat null (mis. sebagian gerakan tanah) aman:
 * event tetap tampil, hanya tanpa marker peta.
 */
export function normalizeEvent(raw) {
  if (!raw || typeof raw !== 'object') return null

  const id = pickFrom([raw], ['id', 'uuid'])
  if (id === null) return null

  const sd =
    raw.source_data && typeof raw.source_data === 'object' ? raw.source_data : null
  const nested = sd?.gunung_api?.koordinat

  const domain =
    detectDomain(raw, sd) ?? pickFrom([raw, sd], ['category', 'type'])
  const label = TYPE_LABELS[domain] ?? (domain ? String(domain) : null)

  const volcanoName = pickFrom([raw, sd], ['nama_gunung_api']) ?? sd?.gunung_api?.nama ?? null
  const judul = pickFrom([raw, sd], ['title', 'judul'])

  const latitude = Number(
    pickFrom([raw, sd], ['latitude', 'lat']) ?? nested?.latitude ?? null,
  )
  const longitude = Number(
    pickFrom([raw, sd], ['longitude', 'lng', 'lon']) ?? nested?.longitude ?? null,
  )

  const officialStatus = pickFrom([raw], ['official_status'])

  return {
    id,
    domain,
    domainLabel: label,
    title: judul ?? (volcanoName ? `Letusan G. ${volcanoName}` : null),
    category: label,
    occurredAt: pickFrom([raw, sd], [
      'event_time',
      'iso_datetime',
      'issued_utc',
      'local_datetime',
      'date',
      'issued',
    ]),
    // Waktu pembaruan pada SUMBER (bukan waktu aplikasi mengambil data).
    updatedAt: pickFrom([raw, sd], ['source_updated_at', 'updated_at', 'updatedAt']),
    // Waktu backend mengambil data dari MAGMA (lihat juga meta.fetched_at).
    fetchedAt: pickFrom([raw], ['fetched_at']),
    latitude: Number.isFinite(latitude) ? latitude : null,
    longitude: Number.isFinite(longitude) ? longitude : null,
    magnitude: pickFrom([raw, sd], ['magnitude']),
    kedalaman: pickFrom([raw, sd], ['kedalaman']),
    lokasi: pickFrom([raw, sd], ['location', 'lokasi']),
    kotaTerdekat: pickFrom([raw, sd], ['kota_terdekat']),
    volcanoName,
    officialStatus,
    activityLevel:
      officialStatus ??
      pickFrom([raw, sd], ['tingkat_aktivitas']) ??
      sd?.gunung_api?.status ??
      null,
    photoUrl: pickFrom([raw, sd], ['foto', 'thumbnail']),
    sourceUrl: pickFrom([raw, sd], ['source_url', 'url', 'detail_url']) ?? sd?.share?.url ?? null,
    sourceName: pickFrom([raw], ['source']),
    description: pickFrom([raw], ['description']),
    // Payload MAGMA asli bila tersedia; dipakai panel detail.
    raw: sd ?? raw,
  }
}

export function toNormalizedEvents(response) {
  return extractEventList(response)
    .map(normalizeEvent)
    .filter((event) => event !== null)
}

/** Terbaru dulu berdasarkan waktu kejadian; item tanpa waktu dipertahankan. */
export function sortEventsByNewest(events) {
  const timeOf = (event) => {
    if (!event.occurredAt) return null
    const time = new Date(event.occurredAt).getTime()
    return Number.isNaN(time) ? null : time
  }
  return [...events].sort((a, b) => (timeOf(b) ?? 0) - (timeOf(a) ?? 0))
}

export function hasCoordinates(event) {
  return event.latitude !== null && event.longitude !== null
}
