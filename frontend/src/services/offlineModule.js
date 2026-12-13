/**
 * Modul Offline-First GeoTron (Orang 4).
 *
 * Fitur:
 * - Registrasi & pemantauan Service Worker (/sw.js) untuk shell offline.
 * - Penyimpanan persisten di IndexedDB (store: areas, events, spatial, meta).
 * - Unduh area berbasis bounding box beserta kejadian & konteks pusatnya.
 * - Sinkronisasi otomatis saat koneksi kembali online & sinkronisasi manual.
 * - Pelaporan status data offline, ukuran cache, dan waktu pembaruan terakhir.
 */
import { getJson } from './apiClient.js'
import { extractEventList, normalizeEvent } from './events.js'

const DB_NAME = 'geotron-offline-db'
const DB_VERSION = 2
const STORE_AREAS = 'areas'
const STORE_EVENTS = 'events'
const STORE_SPATIAL = 'spatial'
const STORE_META = 'meta'
const MAX_SYNC_PAGES = 5
const OFFLINE_EVENT_NAME = 'geotron-offline-updated'
const MAX_SYNC_HISTORY = 20
const FRESH_THRESHOLD_MS = 60 * 60 * 1000 // 1 jam
const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000 // 24 jam

let progressState = { percent: 0, message: '' }
let syncInFlight = null
let swRegistration = null
let initialized = false

function notifyChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_EVENT_NAME))
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia pada browser ini.'))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_AREAS)) {
        db.createObjectStore(STORE_AREAS, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORE_EVENTS)) {
        db.createObjectStore(STORE_EVENTS, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORE_SPATIAL)) {
        db.createObjectStore(STORE_SPATIAL, { keyPath: 'coordKey' })
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Gagal membuka IndexedDB.'))
  })
}

async function withStore(storeName, mode, action) {
  const db = await openDb()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode)
      const store = tx.objectStore(storeName)
      const req = action(store)
      tx.oncomplete = () => resolve(req?.result)
      tx.onerror = () => reject(tx.error ?? new Error('Transaksi IndexedDB gagal.'))
    })
  } finally {
    db.close()
  }
}

async function putManyInStore(storeName, records) {
  if (!records || records.length === 0) return
  const db = await openDb()
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      for (const record of records) {
        store.put(record)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Gagal menyimpan batch ke IndexedDB.'))
    })
  } finally {
    db.close()
  }
}

function insideBbox(event, bbox) {
  if (event.latitude === null || event.longitude === null) return false
  return (
    event.latitude >= bbox.south &&
    event.latitude <= bbox.north &&
    event.longitude >= bbox.west &&
    event.longitude <= bbox.east
  )
}

function makeAreaId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `area-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function coordKeyOf(lat, lng) {
  return `${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`
}

function getServiceWorkerState() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported'
  }
  if (navigator.serviceWorker.controller || swRegistration?.active) return 'active'
  if (swRegistration?.installing || swRegistration?.waiting) return 'installing'
  return 'registered'
}

export async function registerOfflineServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null
  }
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    swRegistration.addEventListener('updatefound', () => {
      const installing = swRegistration.installing
      if (!installing) return
      installing.addEventListener('statechange', () => {
        notifyChange()
      })
    })
    navigator.serviceWorker.addEventListener('controllerchange', notifyChange)
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'SW_TRIGGER_SYNC') {
        syncSavedAreas({ trigger: event.data.trigger ?? 'background-sync' }).catch(() => {
          notifyChange()
        })
      }
    })
    notifyChange()
    return swRegistration
  } catch {
    return null
  }
}

async function getSwCachedAssetCount() {
  if (typeof caches === 'undefined') return 0
  try {
    const keys = await caches.keys()
    let total = 0
    for (const key of keys) {
      if (!key.startsWith('geotron-')) continue
      const cache = await caches.open(key)
      const entries = await cache.keys()
      total += entries.length
    }
    return total
  } catch {
    return 0
  }
}

async function getStorageEstimate() {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return { usage: null, quota: null }
  }
  try {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate()
    return { usage, quota }
  } catch {
    return { usage: null, quota: null }
  }
}

async function registerBackgroundSync() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false
  try {
    const reg = await navigator.serviceWorker.ready
    if ('sync' in reg) {
      await reg.sync.register('geotron-sync-areas')
      return true
    }
  } catch {
    // Background Sync tidak didukung semua browser
  }
  return false
}

export async function listSavedAreas() {
  const rows = await withStore(STORE_AREAS, 'readonly', (store) => store.getAll())
  const list = Array.isArray(rows) ? rows : []
  return list.sort((a, b) => String(b.downloadedAt ?? '').localeCompare(String(a.downloadedAt ?? '')))
}

export async function getLastSyncTime() {
  const record = await withStore(STORE_META, 'readonly', (store) => store.get('lastSyncTime'))
  return record?.value ?? null
}

export function getDownloadProgress() {
  return { ...progressState }
}

/**
 * Menilai kesegaran data offline dari waktu sinkronisasi terakhir.
 * level: 'fresh' (<= 1 jam), 'aging' (<= 24 jam), 'stale' (> 24 jam), 'unknown'.
 * Ini hanya umur salinan lokal, bukan penilaian terhadap isi data MAGMA.
 */
export function evaluateFreshness(isoTimestamp, now = Date.now()) {
  const time = isoTimestamp ? Date.parse(isoTimestamp) : Number.NaN
  if (Number.isNaN(time)) {
    return { level: 'unknown', label: 'Belum disinkronkan', ageMs: null }
  }
  const ageMs = Math.max(0, now - time)
  if (ageMs <= FRESH_THRESHOLD_MS) return { level: 'fresh', label: 'Data terbaru', ageMs }
  if (ageMs <= STALE_THRESHOLD_MS) return { level: 'aging', label: 'Perlu pembaruan', ageMs }
  return { level: 'stale', label: 'Data usang (>24 jam)', ageMs }
}

/** Riwayat sinkronisasi/unduhan terbaru (maks. MAX_SYNC_HISTORY entri, terbaru di depan). */
export async function getSyncHistory() {
  const record = await withStore(STORE_META, 'readonly', (store) => store.get('syncHistory'))
  return Array.isArray(record?.value) ? record.value : []
}

async function appendSyncHistory(entry) {
  try {
    const history = await getSyncHistory()
    const next = [{ at: new Date().toISOString(), ...entry }, ...history].slice(0, MAX_SYNC_HISTORY)
    await withStore(STORE_META, 'readwrite', (store) => store.put({ key: 'syncHistory', value: next }))
  } catch {
    // Riwayat bersifat pelengkap; jangan gagalkan operasi utama.
  }
}

export async function getAllOfflineEvents() {
  const storedEvents = await withStore(STORE_EVENTS, 'readonly', (store) => store.getAll())
  if (Array.isArray(storedEvents) && storedEvents.length > 0) {
    return storedEvents
  }
  const areas = await listSavedAreas()
  const byId = new Map()
  for (const area of areas) {
    for (const rawEvent of area.events ?? []) {
      if (rawEvent?.id && !byId.has(String(rawEvent.id))) {
        byId.set(String(rawEvent.id), rawEvent)
      }
    }
  }
  return [...byId.values()]
}

export async function getOfflineEventById(eventId) {
  if (!eventId) return null
  const direct = await withStore(STORE_EVENTS, 'readonly', (store) => store.get(String(eventId)))
  if (direct) return direct
  const all = await getAllOfflineEvents()
  return all.find((item) => String(item.id) === String(eventId)) ?? null
}

/**
 * Menyimpan satu kejadian (misalnya saat pengguna membuka detail kejadian online)
 * agar tetap dapat diakses kembali ketika perangkat offline.
 */
export async function saveOfflineEvent(item) {
  if (!item || !item.id) return null
  const record = { ...item, id: String(item.id), _cachedAt: new Date().toISOString() }
  await withStore(STORE_EVENTS, 'readwrite', (store) => store.put(record))
  notifyChange()
  return record
}

/**
 * Menyimpan batch kejadian hasil fetch online ke IndexedDB secara diam-diam
 * agar Daftar Kejadian dan Peta tetap terisi saat koneksi tiba-tiba terputus.
 */
export async function cacheOfflineEvents(items) {
  if (!Array.isArray(items) || items.length === 0) return
  const now = new Date().toISOString()
  const valid = items
    .filter((item) => item && item.id)
    .map((item) => ({ ...item, id: String(item.id), _cachedAt: now }))
  if (valid.length === 0) return
  await putManyInStore(STORE_EVENTS, valid)
}

export async function saveOfflineSpatialContext(lat, lng, payload) {
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || !payload) return
  await withStore(STORE_SPATIAL, 'readwrite', (store) =>
    store.put({
      coordKey: coordKeyOf(lat, lng),
      lat: Number(lat),
      lng: Number(lng),
      payload,
      savedAt: new Date().toISOString(),
    }),
  )
}

export async function getOfflineSpatialContext(lat, lng) {
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null
  const exact = await withStore(STORE_SPATIAL, 'readonly', (store) => store.get(coordKeyOf(lat, lng)))
  return exact?.payload ?? null
}

export async function saveOfflineSpatialReport(eventId, payload) {
  if (!eventId || !payload) return
  await withStore(STORE_SPATIAL, 'readwrite', (store) =>
    store.put({
      coordKey: `report:${String(eventId)}`,
      eventId: String(eventId),
      payload,
      savedAt: new Date().toISOString(),
    }),
  )
}

export async function getOfflineSpatialReport(eventId) {
  if (!eventId) return null
  const exact = await withStore(STORE_SPATIAL, 'readonly', (store) =>
    store.get(`report:${String(eventId)}`),
  )
  return exact?.payload ?? null
}

async function fetchBackendEventsForAreas(bboxes, onPageProgress) {
  const allItems = []
  let fetchedPages = 0
  for (let page = 1; page <= MAX_SYNC_PAGES; page += 1) {
    if (onPageProgress) onPageProgress(page, MAX_SYNC_PAGES)
    const response = await getJson('/events', { params: { page } })
    fetchedPages += 1
    const items = extractEventList(response)
    allItems.push(...items)
    if (!response?.meta?.has_more || items.length === 0) {
      break
    }
  }

  return {
    fetchedPages,
    filterForBox: (bbox) => {
      const matched = new Map()
      for (const item of allItems) {
        const normalized = normalizeEvent(item)
        if (normalized && insideBbox(normalized, bbox)) {
          matched.set(String(item.id), item)
        }
      }
      return [...matched.values()]
    },
    bboxesCount: bboxes.length,
  }
}

async function rebuildEventsStoreFromAreas() {
  const areas = await listSavedAreas()
  const unique = new Map()
  for (const area of areas) {
    for (const ev of area.events ?? []) {
      if (ev?.id && !unique.has(String(ev.id))) {
        unique.set(String(ev.id), ev)
      }
    }
  }
  const db = await openDb()
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_EVENTS, 'readwrite')
      const store = tx.objectStore(STORE_EVENTS)
      store.clear()
      for (const ev of unique.values()) {
        store.put(ev)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Gagal memperbarui cache kejadian offline.'))
    })
  } finally {
    db.close()
  }
}

async function prefetchAreaDetailsAndReports(events, onProgress) {
  const MAX_PREFETCH = 12
  const BATCH_SIZE = 3
  const targets = events.slice(0, MAX_PREFETCH)
  const enrichedMap = new Map(events.map((ev) => [String(ev.id), ev]))
  let spatialReportCount = 0

  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    const batch = targets.slice(i, i + BATCH_SIZE)
    await Promise.allSettled(
      batch.map(async (ev) => {
        const id = String(ev.id)
        // Prefetch detail penuh kejadian
        try {
          const detailRes = await getJson(`/events/${encodeURIComponent(id)}`)
          const detailData = detailRes?.data ?? detailRes
          if (detailData?.id) {
            enrichedMap.set(id, { ...ev, ...detailData })
          }
        } catch {
          // Pertahankan item dari daftar bila detail gagal
        }

        // Prefetch Spatial Report per kejadian agar halaman Spatial Report siap 100% offline
        try {
          const reportRes = await getJson(`/events/${encodeURIComponent(id)}/spatial-report`)
          if (reportRes) {
            await saveOfflineSpatialReport(id, reportRes)
            spatialReportCount += 1
          }
        } catch {
          // Beberapa kejadian mungkin tidak memiliki koordinat dalam cakupan MAGMA
        }
      }),
    )
    const done = Math.min(i + BATCH_SIZE, targets.length)
    onProgress?.(done, targets.length)
  }

  return {
    enrichedEvents: [...enrichedMap.values()],
    spatialReportCount,
  }
}

export async function downloadArea(payload) {
  try {
    const areaRecord = await downloadAreaInternal(payload)
    await appendSyncHistory({
      trigger: 'download',
      status: 'success',
      areasUpdated: 1,
      totalEvents: areaRecord.eventCount,
      message: `Area "${areaRecord.label}" diunduh (${areaRecord.eventCount} kejadian, ${areaRecord.spatialReportCount ?? 0} spatial report).`,
    })
    notifyChange()
    return areaRecord
  } catch (err) {
    progressState = { percent: 0, message: '' }
    await appendSyncHistory({
      trigger: 'download',
      status: 'error',
      areasUpdated: 0,
      totalEvents: 0,
      message: err?.message ?? 'Unduh area gagal.',
    })
    notifyChange()
    throw err
  }
}

async function downloadAreaInternal(payload) {
  const south = Number(payload?.south)
  const north = Number(payload?.north)
  const west = Number(payload?.west)
  const east = Number(payload?.east)
  if (![south, north, west, east].every(Number.isFinite)) {
    throw new Error('Koordinat bounding box tidak valid.')
  }

  const label =
    payload?.label?.trim() ||
    `Area ${south.toFixed(2)}, ${west.toFixed(2)} – ${north.toFixed(2)}, ${east.toFixed(2)}`

  progressState = { percent: 10, message: 'Mengambil data kejadian dari backend...' }
  const bbox = { south, north, west, east }

  const { fetchedPages, filterForBox } = await fetchBackendEventsForAreas([bbox], (page, max) => {
    progressState = {
      percent: 10 + Math.round((page / max) * 55),
      message: `Mengunduh halaman kejadian ${page}/${max}...`,
    }
  })

  const rawEvents = filterForBox(bbox)

  let events = rawEvents
  let spatialReportCount = 0
  if (rawEvents.length > 0) {
    progressState = {
      percent: 68,
      message: `Menyiapkan detail & spatial report (0/${Math.min(rawEvents.length, 12)})...`,
    }
    const prefetched = await prefetchAreaDetailsAndReports(rawEvents, (done, total) => {
      progressState = {
        percent: 68 + Math.round((done / Math.max(1, total)) * 18),
        message: `Menyiapkan detail & spatial report (${done}/${total})...`,
      }
    })
    events = prefetched.enrichedEvents
    spatialReportCount = prefetched.spatialReportCount
  }

  let centerContext = null
  const centerLat = Number(((south + north) / 2).toFixed(5))
  const centerLng = Number(((west + east) / 2).toFixed(5))
  if (centerLat >= -11.5 && centerLat <= 6.5 && centerLng >= 94.5 && centerLng <= 141.5) {
    progressState = { percent: 88, message: 'Mengambil konteks wilayah pusat area...' }
    try {
      const spatialRes = await getJson('/spatial/my-location', {
        params: { lat: centerLat, lng: centerLng },
      })
      centerContext = spatialRes?.data ?? null
      if (spatialRes) {
        await saveOfflineSpatialContext(centerLat, centerLng, spatialRes)
      }
    } catch {
      // Konteks pusat bersifat pelengkap; tetap simpan paket area.
    }
  }

  progressState = { percent: 94, message: 'Menyimpan paket offline ke IndexedDB...' }
  const downloadedAt = new Date().toISOString()
  const areaRecord = {
    id: makeAreaId(),
    label,
    south,
    north,
    west,
    east,
    downloadedAt,
    updatedAt: downloadedAt,
    fetchedPages,
    eventCount: events.length,
    spatialReportCount,
    centerContext,
    events,
    sizeBytes: 0,
  }
  areaRecord.sizeBytes = new Blob([JSON.stringify(areaRecord)]).size

  await withStore(STORE_AREAS, 'readwrite', (store) => store.put(areaRecord))
  await putManyInStore(STORE_EVENTS, events)
  await withStore(STORE_META, 'readwrite', (store) => store.put({ key: 'lastSyncTime', value: downloadedAt }))
  await withStore(STORE_META, 'readwrite', (store) =>
    store.put({
      key: 'lastSyncSummary',
      value: {
        status: 'synced',
        syncedAt: downloadedAt,
        areasUpdated: 1,
        totalEvents: events.length,
        trigger: 'download',
      },
    }),
  )

  progressState = { percent: 100, message: 'Selesai' }
  notifyChange()
  return areaRecord
}

export async function removeSavedArea(areaId) {
  if (!areaId) throw new Error('ID area tidak valid.')
  await withStore(STORE_AREAS, 'readwrite', (store) => store.delete(String(areaId)))
  await rebuildEventsStoreFromAreas()
  const remaining = await listSavedAreas()
  if (remaining.length === 0) {
    await withStore(STORE_META, 'readwrite', (store) => store.delete('lastSyncTime'))
    await withStore(STORE_META, 'readwrite', (store) => store.delete('lastSyncSummary'))
  }
  notifyChange()
  return true
}

export async function syncSavedAreas({ trigger = 'manual' } = {}) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Perangkat sedang offline. Sinkronisasi akan berjalan saat koneksi tersedia.')
  }
  if (syncInFlight) return syncInFlight

  syncInFlight = (async () => {
    const areas = await listSavedAreas()
    if (areas.length === 0) {
      return { status: 'idle', areasUpdated: 0, totalEvents: 0, syncedAt: null }
    }

    const syncedAt = new Date().toISOString()
    const { filterForBox } = await fetchBackendEventsForAreas(areas)

    const updatedAreas = []
    for (const area of areas) {
      const events = filterForBox({
        south: area.south,
        north: area.north,
        west: area.west,
        east: area.east,
      })
      const updated = {
        ...area,
        updatedAt: syncedAt,
        downloadedAt: syncedAt,
        eventCount: events.length,
        events,
        sizeBytes: 0,
      }
      updated.sizeBytes = new Blob([JSON.stringify(updated)]).size
      updatedAreas.push(updated)
    }

    await putManyInStore(STORE_AREAS, updatedAreas)
    await rebuildEventsStoreFromAreas()
    const allEvents = await getAllOfflineEvents()
    const summary = {
      status: 'synced',
      syncedAt,
      areasUpdated: updatedAreas.length,
      totalEvents: allEvents.length,
      trigger,
    }
    await withStore(STORE_META, 'readwrite', (store) => store.put({ key: 'lastSyncTime', value: syncedAt }))
    await withStore(STORE_META, 'readwrite', (store) => store.put({ key: 'lastSyncSummary', value: summary }))
    notifyChange()
    return summary
  })()

  try {
    const summary = await syncInFlight
    if (summary.areasUpdated > 0) {
      await appendSyncHistory({
        trigger,
        status: 'success',
        areasUpdated: summary.areasUpdated,
        totalEvents: summary.totalEvents,
        message: `${summary.areasUpdated} area disinkronkan (${summary.totalEvents} kejadian).`,
      })
      notifyChange()
    }
    return summary
  } catch (err) {
    await appendSyncHistory({
      trigger,
      status: 'error',
      areasUpdated: 0,
      totalEvents: 0,
      message: err?.message ?? 'Sinkronisasi gagal.',
    })
    notifyChange()
    throw err
  } finally {
    syncInFlight = null
  }
}

export async function syncSingleArea(areaId, { trigger = 'manual' } = {}) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Perangkat sedang offline. Sinkronisasi akan berjalan saat koneksi tersedia.')
  }
  const area = await withStore(STORE_AREAS, 'readonly', (store) => store.get(String(areaId)))
  if (!area) {
    throw new Error('Area tersimpan tidak ditemukan di IndexedDB.')
  }

  const syncedAt = new Date().toISOString()
  try {
    const { filterForBox } = await fetchBackendEventsForAreas([area])
    const events = filterForBox({
      south: area.south,
      north: area.north,
      west: area.west,
      east: area.east,
    })

    let centerContext = area.centerContext ?? null
    const centerLat = Number(((area.south + area.north) / 2).toFixed(5))
    const centerLng = Number(((area.west + area.east) / 2).toFixed(5))
    if (centerLat >= -11.5 && centerLat <= 6.5 && centerLng >= 94.5 && centerLng <= 141.5) {
      try {
        const spatialRes = await getJson('/spatial/my-location', {
          params: { lat: centerLat, lng: centerLng },
        })
        if (spatialRes) {
          centerContext = spatialRes?.data ?? centerContext
          await saveOfflineSpatialContext(centerLat, centerLng, spatialRes)
        }
      } catch {
        // Pertahankan centerContext sebelumnya bila endpoint spasial gagal.
      }
    }

    const updated = {
      ...area,
      updatedAt: syncedAt,
      downloadedAt: syncedAt,
      eventCount: events.length,
      centerContext,
      events,
      sizeBytes: 0,
    }
    updated.sizeBytes = new Blob([JSON.stringify(updated)]).size

    await withStore(STORE_AREAS, 'readwrite', (store) => store.put(updated))
    await rebuildEventsStoreFromAreas()
    await withStore(STORE_META, 'readwrite', (store) =>
      store.put({ key: 'lastSyncTime', value: syncedAt }),
    )
    await appendSyncHistory({
      trigger,
      status: 'success',
      areasUpdated: 1,
      totalEvents: events.length,
      message: `Area "${updated.label}" diperbarui (${events.length} kejadian).`,
    })
    notifyChange()
    return { status: 'synced', syncedAt, area: updated, totalEvents: events.length }
  } catch (err) {
    await appendSyncHistory({
      trigger,
      status: 'error',
      areasUpdated: 0,
      totalEvents: 0,
      message: `Gagal menyinkronkan "${area.label}": ${err?.message ?? 'Kesalahan jaringan'}`,
    })
    notifyChange()
    throw err
  }
}

export async function clearAllOfflineData() {
  const db = await openDb()
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_AREAS, STORE_EVENTS, STORE_SPATIAL, STORE_META], 'readwrite')
      tx.objectStore(STORE_AREAS).clear()
      tx.objectStore(STORE_EVENTS).clear()
      tx.objectStore(STORE_SPATIAL).clear()
      tx.objectStore(STORE_META).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Gagal membersihkan penyimpanan offline.'))
    })
  } finally {
    db.close()
  }
  notifyChange()
}

export async function getOfflineStatus() {
  const [areas, events, lastSyncTime, summaryRec, swCachedCount, storage] = await Promise.all([
    listSavedAreas().catch(() => []),
    getAllOfflineEvents().catch(() => []),
    getLastSyncTime().catch(() => null),
    withStore(STORE_META, 'readonly', (store) => store.get('lastSyncSummary')).catch(() => null),
    getSwCachedAssetCount(),
    getStorageEstimate(),
  ])

  const totalSizeBytes = areas.reduce((sum, a) => sum + (Number(a.sizeBytes) || 0), 0)
  return {
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    swState: getServiceWorkerState(),
    swCachedCount,
    storageUsage: storage.usage,
    storageQuota: storage.quota,
    areaCount: areas.length,
    eventCount: events.length,
    totalSizeBytes,
    lastSyncTime,
    lastSyncSummary: summaryRec?.value ?? null,
    freshness: evaluateFreshness(lastSyncTime),
    syncing: Boolean(syncInFlight),
  }
}

export function subscribeOfflineChanges(listener) {
  if (typeof window === 'undefined') return () => {}
  const handler = () => listener()
  window.addEventListener(OFFLINE_EVENT_NAME, handler)
  window.addEventListener('online', handler)
  window.addEventListener('offline', handler)
  return () => {
    window.removeEventListener(OFFLINE_EVENT_NAME, handler)
    window.removeEventListener('online', handler)
    window.removeEventListener('offline', handler)
  }
}

export function initOfflineModule() {
  if (typeof window === 'undefined') return null
  if (!window.geotronOffline) {
    window.geotronOffline = {
      listSavedAreas,
      downloadArea,
      removeSavedArea,
      getLastSyncTime,
      getDownloadProgress,
      getAllOfflineEvents,
      getOfflineEventById,
      saveOfflineEvent,
      cacheOfflineEvents,
      getOfflineSpatialContext,
      saveOfflineSpatialContext,
      getOfflineSpatialReport,
      saveOfflineSpatialReport,
      syncSavedAreas,
      syncSingleArea,
      clearAllOfflineData,
      getOfflineStatus,
      getSyncHistory,
      evaluateFreshness,
    }
  }
  if (!initialized) {
    initialized = true
    void registerOfflineServiceWorker()
    let reconnectTimer = null
    window.addEventListener('online', () => {
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      reconnectTimer = window.setTimeout(() => {
        syncSavedAreas({ trigger: 'auto-online' }).catch(() => {
          notifyChange()
        })
      }, 1200)
      notifyChange()
    })
    window.addEventListener('offline', () => {
      void registerBackgroundSync()
      notifyChange()
    })
  }
  return window.geotronOffline
}
