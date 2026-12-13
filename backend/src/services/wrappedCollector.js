import { settings } from '../config/settings.js'
import {
  getCache,
  getWrappedSnapshot,
  markCacheError,
  markWrappedSnapshotError,
  putCache,
  putWrappedSnapshot,
} from '../models/cacheStore.js'
import { fetchMagma } from './magmaService.js'
import {
  normalizeEarthquakeRecords,
  normalizeEruptionRecords,
  normalizeGroundMovementRecords,
  normalizePressReleaseRecords,
  normalizeVarList,
  normalizeVolcanoList,
  normalizeVolcanoStatus,
  normalizeVonaRecords,
  toFiniteNumber,
} from './wrappedNormalizer.js'

function buildCacheKey(path, query = {}) {
  const qs = new URLSearchParams(
    Object.entries(query)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .sort(([a], [b]) => a.localeCompare(b)),
  ).toString()
  return qs ? `${settings.magmaBaseUrl}${path}?${qs}` : `${settings.magmaBaseUrl}${path}`
}

async function cachedUpstreamFetch(path, query = {}, { force = false, ttlSeconds = settings.wrappedCacheTtlSeconds } = {}) {
  const key = buildCacheKey(path, query)
  const cached = getCache(key)
  const ageMs = cached ? Date.now() - Date.parse(cached.fetchedAt) : Infinity
  if (!force && cached && ageMs < ttlSeconds * 1000) {
    return { ...cached, cache: 'hit', key }
  }

  try {
    const payload = await fetchMagma(path, query)
    return { ...putCache(key, payload), cache: 'miss', key }
  } catch (error) {
    if (cached) {
      markCacheError(key, error.message)
      return { ...cached, cache: 'stale', staleReason: error.code ?? 'UPSTREAM_ERROR', key }
    }
    throw error
  }
}

function extractPaginated(payload) {
  if (Array.isArray(payload)) {
    return { items: payload, currentPage: 1, lastPage: 1, total: payload.length, perPage: payload.length }
  }
  const items = Array.isArray(payload?.data) ? payload.data : []
  const meta = payload?.meta && typeof payload.meta === 'object' ? payload.meta : payload
  const currentPage = toFiniteNumber(meta?.current_page) ?? 1
  const lastPage = toFiniteNumber(meta?.last_page) ?? 1
  const total = toFiniteNumber(meta?.total) ?? items.length
  const perPage = toFiniteNumber(meta?.per_page) ?? (items.length || null)
  return { items, currentPage, lastPage, total, perPage }
}

async function collectPaginated({
  path,
  baseQuery = {},
  maxPages,
  startDate = null,
  getItemDate = null,
  force = false,
}) {
  const allItems = []
  let pagesFetched = 0
  let totalPages = 1
  let totalAvailableApi = null
  let perPage = null
  let latestFetchedAt = null
  let cacheMode = 'hit'
  let errorInfo = null
  let reachedBeforeStart = false

  for (let page = 1; page <= maxPages; page += 1) {
    let result
    try {
      result = await cachedUpstreamFetch(path, { ...baseQuery, page }, { force })
    } catch (error) {
      errorInfo = { code: error.code ?? 'UPSTREAM_ERROR', message: error.message }
      break
    }

    pagesFetched += 1
    latestFetchedAt = !latestFetchedAt || result.fetchedAt > latestFetchedAt ? result.fetchedAt : latestFetchedAt
    if (result.cache === 'stale') cacheMode = 'stale'
    else if (result.cache === 'miss' && cacheMode !== 'stale') cacheMode = 'miss'

    const pageInfo = extractPaginated(result.payload)
    totalPages = Math.max(1, pageInfo.lastPage)
    totalAvailableApi = pageInfo.total
    perPage = pageInfo.perPage
    allItems.push(...pageInfo.items)

    if (pageInfo.items.length === 0 || pageInfo.currentPage >= pageInfo.lastPage) {
      break
    }

    if (startDate && getItemDate) {
      const dates = pageInfo.items.map(getItemDate).filter(Boolean)
      if (dates.length > 0 && dates.every((d) => d < startDate)) {
        reachedBeforeStart = true
        break
      }
    }
  }

  const hasData = pagesFetched > 0
  const isComplete = hasData && !errorInfo && (pagesFetched >= totalPages || reachedBeforeStart)
  return {
    items: allItems,
    meta: {
      source: path,
      status: !hasData ? 'unavailable' : errorInfo || cacheMode === 'stale' ? 'partial' : 'ok',
      cache: hasData ? cacheMode : 'miss',
      retrieved_records: allItems.length,
      total_available_api: totalAvailableApi,
      pages_fetched: pagesFetched,
      total_pages: pagesFetched > 0 ? totalPages : 0,
      per_page: perPage,
      is_complete: isComplete,
      reached_period_start: reachedBeforeStart,
      fetched_at: latestFetchedAt,
      error: errorInfo,
    },
  }
}

async function collectSingle(path, query = {}, { force = false } = {}) {
  try {
    const result = await cachedUpstreamFetch(path, query, { force })
    return {
      payload: result.payload,
      meta: {
        source: path,
        status: result.cache === 'stale' ? 'stale' : 'ok',
        cache: result.cache,
        fetched_at: result.fetchedAt,
        error: null,
      },
    }
  } catch (error) {
    return {
      payload: null,
      meta: {
        source: path,
        status: 'unavailable',
        cache: 'miss',
        fetched_at: null,
        error: { code: error.code ?? 'UPSTREAM_ERROR', message: error.message },
      },
    }
  }
}

function emptyDataset(mode = 'mock') {
  const unavailableMeta = (source) => ({
    source,
    status: 'unavailable',
    cache: 'miss',
    retrieved_records: 0,
    total_available_api: null,
    pages_fetched: 0,
    total_pages: 0,
    per_page: null,
    is_complete: false,
    fetched_at: null,
    error: { code: 'MOCK_MODE', message: mode === 'mock' ? 'Backend berjalan dalam mode mock tanpa dataset MAGMA.' : 'Data sumber tidak tersedia.' },
  })
  return {
    fetched_at: new Date().toISOString(),
    mode,
    volcanoes: [],
    volcano_status: [],
    var_reports: [],
    eruptions: [],
    vona: [],
    earthquakes: [],
    ground_movements: [],
    press_releases: [],
    visual_cameras: { total: null, items: [] },
    dashboard_statistics: null,
    dashboard_rektek: null,
    sources: {
      volcano_list: unavailableMeta('/api/v2/volcano/list'),
      volcano_status: unavailableMeta('/api/v2/geohazard-dashboard/gunung-api'),
      volcano_var: unavailableMeta('/api/v2/volcano/var'),
      volcano_visual: unavailableMeta('/api/v2/volcano/visual'),
      eruption: unavailableMeta('/api/v2/volcano/ven'),
      vona: unavailableMeta('/api/v2/volcano/vona'),
      earthquake: unavailableMeta('/api/v2/earthquake-tsunami'),
      ground_movement: unavailableMeta('/api/v2/ground-movement'),
      press_release: unavailableMeta('/api/v2/press-release'),
      dashboard_statistics: unavailableMeta('/api/v2/geohazard-dashboard/statistics'),
      dashboard_rektek: unavailableMeta('/api/v2/geohazard-dashboard/rektek'),
    },
  }
}

export async function collectWrappedDataset(options = {}) {
  const {
    startDate = null,
    endDate = null,
    volcanoCode = null,
    periodDays = 30,
    maxPages = settings.wrappedMaxPages,
    force = false,
  } = options

  if (settings.magmaMode === 'mock') {
    return emptyDataset('mock')
  }

  const snapshotKey = `wrapped:dataset:v1:${startDate ?? 'all'}:${endDate ?? 'all'}:${volcanoCode ?? 'all'}:${maxPages}`
  const cachedSnapshot = getWrappedSnapshot(snapshotKey)
  const snapshotAgeMs = cachedSnapshot ? Date.now() - Date.parse(cachedSnapshot.fetchedAt) : Infinity
  if (!force && cachedSnapshot && snapshotAgeMs < settings.wrappedCacheTtlSeconds * 1000) {
    return { ...cachedSnapshot.payload, cache: 'hit' }
  }

  try {
    const safeMaxPages = Math.max(1, Math.min(Number(maxPages) || settings.wrappedMaxPages, 30))
    const safePeriodDays = Math.max(1, Math.min(Number(periodDays) || 30, 365))

    const useEqFilter = Boolean(startDate || endDate)
    const useGmFilter = Boolean(startDate || endDate)
    const venPath = volcanoCode ? '/api/v2/volcano/ven/filter' : '/api/v2/volcano/ven'
    const vonaPath = volcanoCode ? '/api/v2/volcano/vona/filter' : '/api/v2/volcano/vona'

    const [
      volcanoListRes,
      volcanoStatusRes,
      volcanoVarRes,
      volcanoVisualRes,
      statsRes,
      rektekRes,
      eqRes,
      gmRes,
      prRes,
      venRes,
      vonaRes,
    ] = await Promise.all([
      collectSingle('/api/v2/volcano/list', {}, { force }),
      collectSingle('/api/v2/geohazard-dashboard/gunung-api', {}, { force }),
      collectSingle('/api/v2/volcano/var', {}, { force }),
      collectSingle('/api/v2/volcano/visual', { page: 0, size: 100 }, { force }),
      collectSingle('/api/v2/geohazard-dashboard/statistics', { period: safePeriodDays }, { force }),
      collectSingle('/api/v2/geohazard-dashboard/rektek', {}, { force }),
      collectPaginated({
        path: useEqFilter ? '/api/v2/earthquake-tsunami/filter' : '/api/v2/earthquake-tsunami',
        baseQuery: useEqFilter ? { start_date: startDate, end_date: endDate } : {},
        maxPages: safeMaxPages,
        startDate,
        getItemDate: (item) => (item.local_datetime ?? item.date ?? '').slice(0, 10) || null,
        force,
      }),
      collectPaginated({
        path: useGmFilter ? '/api/v2/ground-movement/filter' : '/api/v2/ground-movement',
        baseQuery: useGmFilter ? { start_date: startDate, end_date: endDate } : {},
        maxPages: safeMaxPages,
        startDate,
        getItemDate: (item) => (item.iso_datetime ?? item.local_datetime ?? '').slice(0, 10) || null,
        force,
      }),
      collectPaginated({
        path: '/api/v2/press-release',
        baseQuery: { limit: 50, start_date: startDate, end_date: endDate, volcode: volcanoCode },
        maxPages: Math.min(safeMaxPages, 10),
        startDate,
        getItemDate: (item) => (item.date ?? '').slice(0, 10) || null,
        force,
      }),
      collectPaginated({
        path: venPath,
        baseQuery: volcanoCode ? { code: volcanoCode, start_date: startDate, end_date: endDate } : {},
        maxPages: safeMaxPages,
        startDate,
        getItemDate: (item) => (item.local_date ?? item.iso_datetime ?? item.local_datetime ?? '').slice(0, 10) || null,
        force,
      }),
      collectPaginated({
        path: vonaPath,
        baseQuery: volcanoCode ? { code: volcanoCode, start_date: startDate, end_date: endDate } : {},
        maxPages: safeMaxPages,
        startDate,
        getItemDate: (item) => (item.issued_utc ?? item.issued ?? '').slice(0, 10) || null,
        force,
      }),
    ])

    let statusFallbackRes = volcanoStatusRes
    if (volcanoStatusRes.meta.status === 'unavailable') {
      const alt = await collectSingle('/api/v2/volcano/list/status', {}, { force })
      if (alt.meta.status !== 'unavailable') statusFallbackRes = alt
    }

    const volcanoes = normalizeVolcanoList(volcanoListRes.payload)
    const provinceMap = new Map(
      volcanoes.filter((v) => v.code && v.province).map((v) => [v.code, v.province]),
    )

    const visualPayload = volcanoVisualRes.payload?.data ?? volcanoVisualRes.payload
    const visualItems = Array.isArray(visualPayload?.data) ? visualPayload.data : []
    const visualTotal = toFiniteNumber(visualPayload?.total) ?? (visualItems.length || null)

    const allFetchedTimestamps = [
      volcanoListRes.meta.fetched_at,
      statusFallbackRes.meta.fetched_at,
      volcanoVarRes.meta.fetched_at,
      volcanoVisualRes.meta.fetched_at,
      eqRes.meta.fetched_at,
      gmRes.meta.fetched_at,
      prRes.meta.fetched_at,
      venRes.meta.fetched_at,
      vonaRes.meta.fetched_at,
    ].filter(Boolean).sort()

    const dataset = {
      fetched_at: allFetchedTimestamps.at(-1) ?? new Date().toISOString(),
      mode: settings.magmaMode,
      cache: 'miss',
      volcanoes,
      volcano_status: normalizeVolcanoStatus(statusFallbackRes.payload),
      var_reports: normalizeVarList(volcanoVarRes.payload),
      eruptions: normalizeEruptionRecords(venRes.items, provinceMap),
      vona: normalizeVonaRecords(vonaRes.items, provinceMap),
      earthquakes: normalizeEarthquakeRecords(eqRes.items),
      ground_movements: normalizeGroundMovementRecords(gmRes.items),
      press_releases: normalizePressReleaseRecords(prRes.items, provinceMap),
      visual_cameras: {
        total: visualTotal,
        items: visualItems.map((cam) => ({
          id: cam.id ?? null,
          volcano_code: cam.volcano_code ?? null,
          volcano_name: cam.volcano_name ?? null,
          station: cam.station ?? null,
          sensor: cam.sensor ?? null,
        })),
      },
      dashboard_statistics: statsRes.payload && typeof statsRes.payload === 'object' ? statsRes.payload : null,
      dashboard_rektek: rektekRes.payload && typeof rektekRes.payload === 'object' ? rektekRes.payload : null,
      sources: {
        volcano_list: volcanoListRes.meta,
        volcano_status: statusFallbackRes.meta,
        volcano_var: volcanoVarRes.meta,
        volcano_visual: volcanoVisualRes.meta,
        eruption: venRes.meta,
        vona: vonaRes.meta,
        earthquake: eqRes.meta,
        ground_movement: gmRes.meta,
        press_release: prRes.meta,
        dashboard_statistics: statsRes.meta,
        dashboard_rektek: rektekRes.meta,
      },
    }

    const hasAnyOk = Object.values(dataset.sources).some((s) => s.status !== 'unavailable')
    if (hasAnyOk) {
      putWrappedSnapshot(snapshotKey, dataset, dataset.fetched_at)
    } else if (cachedSnapshot) {
      markWrappedSnapshotError(snapshotKey, 'All upstream sources failed.')
      return { ...cachedSnapshot.payload, cache: 'stale' }
    }

    return dataset
  } catch (error) {
    if (cachedSnapshot) {
      markWrappedSnapshotError(snapshotKey, error.message)
      return { ...cachedSnapshot.payload, cache: 'stale' }
    }
    throw error
  }
}
