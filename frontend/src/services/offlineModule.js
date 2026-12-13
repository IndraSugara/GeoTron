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
    notifyChange()
    return swRegistration
  } catch {
    return null
  }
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

export async function downloadArea(payload) {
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

  const events = filterForBox(bbox)

  let centerContext = null
  const centerLat = Number(((south + north) / 2).toFixed(5))
  const centerLng = Number(((west + east) / 2).toFixed(5))
  if (centerLat >= -11.5 && centerLat <= 6.5 && centerLng >= 94.5 && centerLng <= 141.5) {
    progressState = { percent: 80, message: 'Mengambil konteks wilayah pusat area...' }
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

  progressState = { percent: 92, message: 'Menyimpan paket offline ke IndexedDB...' }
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
    return await syncInFlight
  } finally {
    syncInFlight = null
  }
}

export async function getOfflineStatus() {
  const [areas, events, lastSyncTime, summaryRec] = await Promise.all([
    listSavedAreas().catch(() => []),
    getAllOfflineEvents().catch(() => []),
    getLastSyncTime().catch(() => null),
    withStore(STORE_META, 'readonly', (store) => store.get('lastSyncSummary')).catch(() => null),
  ])

  const totalSizeBytes = areas.reduce((sum, a) => sum + (Number(a.sizeBytes) || 0), 0)
  return {
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    swState: getServiceWorkerState(),
    areaCount: areas.length,
    eventCount: events.length,
    totalSizeBytes,
    lastSyncTime,
    lastSyncSummary: summaryRec?.value ?? null,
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
      getOfflineSpatialContext,
      saveOfflineSpatialContext,
      syncSavedAreas,
      getOfflineStatus,
    }
  }
  if (!initialized) {
    initialized = true
    void registerOfflineServiceWorker()
    window.addEventListener('online', () => {
      syncSavedAreas({ trigger: 'auto-online' }).catch(() => {
        notifyChange()
      })
    })
    window.addEventListener('offline', notifyChange)
  }
  return window.geotronOffline
}
