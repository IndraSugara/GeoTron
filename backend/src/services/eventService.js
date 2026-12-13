import { settings } from '../config/settings.js'
import { getCache, listCacheMetadata, markCacheError, putCache } from '../models/cacheStore.js'
import { fetchMagma, fetchPublicMagma } from './magmaService.js'
import { AppError } from '../utils/errors.js'

const sources = {
  eruption: { path: '/api/v2/volcano/ven', label: 'Volcano Eruption Notice (VEN)' },
  ground_movement: { path: '/api/v2/ground-movement', label: 'Gerakan Tanah' },
  earthquake: { path: '/api/v2/earthquake-tsunami', label: 'Gempa Bumi' },
}
const validTypes = new Set(Object.keys(sources))

function parsePage(value, fallback, max) {
  if (value === undefined) return fallback
  if (!/^\d+$/.test(String(value))) throw new AppError(400, 'INVALID_QUERY', 'Pagination values must be positive integers.')
  const parsed = Number(value)
  if (parsed < 1 || parsed > max) throw new AppError(400, 'INVALID_QUERY', `Pagination values must be between 1 and ${max}.`)
  return parsed
}

function validateDate(value, name) {
  if (value === undefined || value === '') return
  const parsed = Date.parse(`${value}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value) {
    throw new AppError(400, 'INVALID_QUERY', `${name} must use YYYY-MM-DD format.`)
  }
}

function validCoordinates(latitude, longitude) {
  return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
    && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
}

function unwrap(payload) {
  return payload?.data && !Array.isArray(payload.data) ? payload.data : payload
}

function assertListResponse(payload, label) {
  if (!payload || !Array.isArray(payload.data)) {
    throw new AppError(502, 'MAGMA_INVALID_RESPONSE', `${label} returned an unexpected list response.`)
  }
}

async function cachedFetch(key, loader, { force = false, ttlSeconds = settings.cacheTtlSeconds } = {}) {
  const cached = getCache(key)
  const ageMs = cached ? Date.now() - Date.parse(cached.fetchedAt) : Infinity
  if (!force && cached && ageMs < ttlSeconds * 1000) {
    return { ...cached, cache: 'hit' }
  }

  try {
    const payload = await loader()
    return { ...putCache(key, payload), cache: 'miss' }
  } catch (error) {
    if (cached) {
      markCacheError(key, error.message)
      return { ...cached, cache: 'stale', staleReason: error.code ?? 'UPSTREAM_ERROR' }
    }
    throw error
  }
}

function normalizeEvent(kind, item, fetchedAt) {
  const record = kind === 'ground_movement' && item?.laporan ? item.laporan : item
  const sourceId = record?.id
  if (typeof sourceId !== 'string' || sourceId.length === 0) return null

  let title
  let latitude
  let longitude
  let description
  let location
  let officialStatus
  let eventTime
  let sourceUrl
  if (kind === 'eruption') {
    title = record.nama_gunung_api ? `Erupsi ${record.nama_gunung_api}` : 'Kejadian letusan'
    latitude = record.latitude
    longitude = record.longitude
    description = [record.deskripsi?.visual, record.deskripsi?.instrumental].filter(Boolean).join('\n') || null
    location = record.nama_gunung_api ?? null
    officialStatus = record.tingkat_aktivitas ?? null
    eventTime = record.iso_datetime ?? record.local_datetime ?? null
    sourceUrl = item.share?.url ?? null
  } else if (kind === 'ground_movement') {
    title = record.judul ?? 'Laporan gerakan tanah'
    latitude = record.latitude
    longitude = record.longitude
    description = record.deskripsi ?? null
    location = [record.kelurahan, record.kecamatan, record.kabupaten_kota, record.provinsi].filter(Boolean).join(', ') || null
    eventTime = record.iso_datetime ?? record.local_datetime ?? null
    sourceUrl = item.share?.url ?? item.url ?? null
  } else {
    title = record.judul ?? 'Kajian gempa bumi'
    latitude = record.latitude
    longitude = record.longitude
    description = record.deskripsi ?? null
    location = record.lokasi ?? record.kota_terdekat ?? null
    eventTime = record.local_datetime ?? record.date ?? null
    sourceUrl = item.share?.url ?? item.url ?? null
  }

  return {
    id: `${kind}:${sourceId}`,
    source_id: sourceId,
    title,
    event_type: kind,
    latitude: validCoordinates(latitude, longitude) ? latitude : null,
    longitude: validCoordinates(latitude, longitude) ? longitude : null,
    official_status: officialStatus,
    description,
    location,
    event_time: eventTime,
    source: 'MAGMA',
    source_url: sourceUrl,
    source_updated_at: record.updated_at ?? record.updated ?? null,
    fetched_at: fetchedAt,
    source_data: item,
  }
}

function matchesFilters(event, filters) {
  if (filters.event_type && filters.event_type !== event.event_type) return false
  if (filters.search) {
    const searchText = `${event.title} ${event.description ?? ''} ${event.location ?? ''}`.toLocaleLowerCase()
    if (!searchText.includes(filters.search.toLocaleLowerCase())) return false
  }
  const day = event.event_time?.slice(0, 10)
  if (filters.start_date && (!day || day < filters.start_date)) return false
  if (filters.end_date && (!day || day > filters.end_date)) return false
  return true
}

function upstreamQuery(kind, filters, page) {
  const query = { page }
  if (kind === 'eruption') {
    if (filters.code) {
      return {
        path: '/api/v2/volcano/ven/filter',
        query: { code: filters.code, start_date: filters.start_date, end_date: filters.end_date, page },
      }
    }
  } else if (kind === 'ground_movement' && (filters.search || filters.start_date || filters.end_date || filters.province_id || filters.city_id)) {
    return {
      path: '/api/v2/ground-movement/filter',
      query: { search: filters.search, start_date: filters.start_date, end_date: filters.end_date, province_id: filters.province_id, city_id: filters.city_id, page },
    }
  } else if (kind === 'earthquake' && (filters.search || filters.start_date || filters.end_date)) {
    return {
      path: '/api/v2/earthquake-tsunami/filter',
      query: { search: filters.search, start_date: filters.start_date, end_date: filters.end_date, page },
    }
  }
  return { path: sources[kind].path, query }
}

export async function listEvents(query = {}, { force = false } = {}) {
  const page = parsePage(query.page, 1, 100000)
  const filters = {
    event_type: query.event_type,
    search: typeof query.search === 'string' ? query.search.trim().slice(0, 120) : undefined,
    code: query.code,
    start_date: query.start_date,
    end_date: query.end_date,
    province_id: query.province_id,
    city_id: query.city_id,
  }
  if (filters.event_type && !validTypes.has(filters.event_type)) {
    throw new AppError(400, 'INVALID_QUERY', `event_type must be one of: ${[...validTypes].join(', ')}.`)
  }
  if (filters.event_type === 'eruption' && (filters.start_date || filters.end_date) && !filters.code) {
    throw new AppError(400, 'INVALID_QUERY', 'code is required by MAGMA when filtering volcano eruptions by date.')
  }
  validateDate(filters.start_date, 'start_date')
  validateDate(filters.end_date, 'end_date')
  if (filters.start_date && filters.end_date && filters.end_date < filters.start_date) {
    throw new AppError(400, 'INVALID_QUERY', 'end_date must be on or after start_date.')
  }

  if (settings.magmaMode === 'mock') {
    return { data: [], meta: { page, returned: 0, mode: 'mock', fetched_at: new Date().toISOString(), sources: {} } }
  }

  const requestedKinds = filters.event_type ? [filters.event_type] : [...validTypes]
  const results = await Promise.all(requestedKinds.map(async (kind) => {
    const upstream = upstreamQuery(kind, filters, page)
    const key = `${settings.magmaBaseUrl}${upstream.path}?${new URLSearchParams(Object.entries(upstream.query).filter(([, value]) => value !== undefined && value !== ''))}`
    const result = await cachedFetch(key, async () => {
      const payload = await fetchMagma(upstream.path, upstream.query)
      assertListResponse(payload, sources[kind].label)
      return payload
    }, { force })
    return { kind, result }
  }))

  const events = results.flatMap(({ kind, result }) => result.payload.data
    .map((item) => normalizeEvent(kind, item, result.fetchedAt))
    .filter((event) => event && matchesFilters(event, filters)))
    .sort((left, right) => String(right.event_time ?? '').localeCompare(String(left.event_time ?? '')))
  const fetchedAt = results.map(({ result }) => result.fetchedAt).sort().at(-1) ?? new Date().toISOString()

  return {
    data: events,
    meta: {
      page,
      returned: events.length,
      source: 'MAGMA',
      fetched_at: fetchedAt,
      cache: results.every(({ result }) => result.cache === 'hit') ? 'hit' : results.some(({ result }) => result.cache === 'stale') ? 'stale' : 'miss',
      upstream_pages: Object.fromEntries(results.map(({ kind, result }) => [kind, result.payload.meta ?? null])),
      has_more: results.some(({ result }) => result.payload.meta?.current_page < result.payload.meta?.last_page),
    },
  }
}

export async function getEvent(eventId) {
  const separator = eventId.indexOf(':')
  const kind = separator > 0 ? eventId.slice(0, separator) : null
  const sourceId = separator > 0 ? eventId.slice(separator + 1) : eventId
  if (!validTypes.has(kind) || !sourceId) {
    throw new AppError(400, 'INVALID_EVENT_ID', 'Event IDs must use the type:id format returned by GET /api/events.')
  }
  if (settings.magmaMode === 'mock') {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'No mock event records are configured.')
  }
  const detailPath = kind === 'eruption'
    ? `/api/v2/volcano/ven/${encodeURIComponent(sourceId)}`
    : kind === 'ground_movement'
      ? `/api/v2/ground-movement/${encodeURIComponent(sourceId)}`
      : `/api/v2/earthquake-tsunami/${encodeURIComponent(sourceId)}`
  const key = `detail:${settings.magmaBaseUrl}:${kind}:${sourceId}`
  const result = await cachedFetch(key, () => fetchMagma(detailPath))
  const item = unwrap(result.payload)
  const normalized = normalizeEvent(kind, item, result.fetchedAt)
  if (!normalized) throw new AppError(502, 'MAGMA_INVALID_RESPONSE', 'MAGMA detail response does not contain a stable event ID.')
  return { data: { ...normalized, source_data: item }, meta: { source: 'MAGMA', fetched_at: result.fetchedAt, cache: result.cache } }
}

export async function lookupLocationContext(rawLat, rawLng) {
  if (rawLat === undefined || rawLat === null || rawLat === '' || rawLng === undefined || rawLng === null || rawLng === '') {
    throw new AppError(400, 'INVALID_QUERY', 'lat and lng query parameters are required.')
  }
  const latitude = Number(rawLat)
  const longitude = Number(rawLng)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new AppError(400, 'INVALID_QUERY', 'lat and lng query parameters must be valid numbers.')
  }
  if (latitude < -11.5 || latitude > 6.5 || longitude < 94.5 || longitude > 141.5) {
    throw new AppError(422, 'COORDINATES_OUT_OF_RANGE', 'The event coordinates fall outside the MAGMA Indonesia geospatial lookup range.')
  }
  if (settings.magmaMode === 'mock') {
    return { success: true, data: null, meta: { source: 'MAGMA Geospatial API', mode: 'mock', fetched_at: new Date().toISOString() } }
  }
  const key = `spatial:${settings.magmaBaseUrl}:${latitude}:${longitude}`
  const result = await cachedFetch(key, () => fetchPublicMagma('/api/public/geohazard/my-location', { lat: latitude, lng: longitude }), { ttlSeconds: 60 })
  return { ...result.payload, meta: { source: 'MAGMA Geospatial API', fetched_at: result.fetchedAt, cache: result.cache } }
}

export async function getSpatialReport(eventId) {
  const detail = await getEvent(eventId)
  const { latitude, longitude } = detail.data
  if (latitude === null || longitude === null) {
    throw new AppError(422, 'COORDINATES_UNAVAILABLE', 'This source record does not provide valid coordinates for a location lookup.')
  }
  return lookupLocationContext(latitude, longitude)
}

export async function getAdministrativeArea(areaPath) {
  if (settings.magmaMode === 'mock') {
    return { success: true, data: [], meta: { source: 'MAGMA', mode: 'mock', fetched_at: new Date().toISOString() } }
  }
  const key = `${settings.magmaBaseUrl}${areaPath}`
  const result = await cachedFetch(key, () => fetchMagma(areaPath), { ttlSeconds: 3600 })
  return { ...result.payload, meta: { source: 'MAGMA', fetched_at: result.fetchedAt, cache: result.cache } }
}

export async function getSyncMetadata() {
  const rows = listCacheMetadata()
  const datasets = rows.map((row) => ({
    key: row.cache_key,
    fetched_at: row.fetched_at,
    last_error: row.last_error,
    age_seconds: Math.max(0, Math.floor((Date.now() - Date.parse(row.fetched_at)) / 1000)),
  }))
  return {
    service: 'GeoTron API',
    mode: settings.magmaMode,
    source: 'MAGMA Indonesia / PVMBG',
    base_url: settings.magmaBaseUrl,
    credentials_configured: Boolean(settings.magmaAccessToken || (settings.magmaAppId && settings.magmaAppSecret)),
    cache_ttl_seconds: settings.cacheTtlSeconds,
    last_fetched_at: datasets.map((dataset) => dataset.fetched_at).sort().at(-1) ?? null,
    cached_datasets: datasets,
  }
}

export const eventInternals = { normalizeEvent, validCoordinates, matchesFilters }