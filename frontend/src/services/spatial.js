/**
 * Jembatan UI ke modul Spatial Context Report (Orang 5).
 *
 * Berbasis koleksi MAGMA Open API v2 (lihat file Postman di root repo),
 * kandidat sumber data konteks lokasi:
 * - GET /api/public/geohazard/my-location?lat&lng  (TANPA token upstream)
 *   -> provinsi, kab/kota, zona KRB gunung api, gerakan tanah, gempa,
 *      tsunami pada satu titik koordinat.
 * - GET /api/v2/area/provinces | .../cities | .../districts
 *   -> wilayah administratif berjenjang.
 *
 * KONTRAK BACKEND INTERNAL (proposal, menunggu Orang 1/Orang 5):
 * - GET {BASE}/spatial/my-location?lat&lng -> proxy my-location MAGMA.
 * - GET {BASE}/spatial/provinces
 * - GET {BASE}/spatial/provinces/{provinceId}/cities
 * - GET {BASE}/spatial/cities/{cityId}/districts
 * - GET {BASE}/events/{id}/spatial-report -> ringkasan laporan lokasi
 *   kejadian yang digabungkan dari sumber resmi di atas.
 *
 * Frontend hanya menampilkan hasil apa adanya (laporan deskriptif);
 * tidak menambah analisis atau interpretasi sendiri.
 */

import { ApiError, getJson } from './apiClient.js'

function isOfflineFallbackError(err) {
  if (!(err instanceof ApiError)) return false
  if (err.status === 0 || err.status === 503) return true
  return typeof navigator !== 'undefined' && !navigator.onLine
}

export async function fetchLocationContext(latitude, longitude, { signal } = {}) {
  try {
    const res = await getJson('/spatial/my-location', {
      params: { lat: latitude, lng: longitude },
      signal,
    })
    if (typeof window !== 'undefined' && window.geotronOffline?.saveOfflineSpatialContext && res) {
      window.geotronOffline.saveOfflineSpatialContext(latitude, longitude, res).catch(() => {})
    }
    return res
  } catch (err) {
    if (isOfflineFallbackError(err) && typeof window !== 'undefined' && window.geotronOffline?.getOfflineSpatialContext) {
      const cached = await window.geotronOffline.getOfflineSpatialContext(latitude, longitude)
      if (cached) return cached
    }
    throw err
  }
}

export function fetchProvinces({ signal } = {}) {
  return getJson('/spatial/provinces', { signal })
}

export function fetchCities(provinceId, { signal } = {}) {
  return getJson(`/spatial/provinces/${encodeURIComponent(provinceId)}/cities`, {
    signal,
  })
}

export function fetchDistricts(cityId, { signal } = {}) {
  return getJson(`/spatial/cities/${encodeURIComponent(cityId)}/districts`, {
    signal,
  })
}

export async function fetchSpatialReport(eventId, { signal } = {}) {
  try {
    const res = await getJson(`/events/${encodeURIComponent(eventId)}/spatial-report`, {
      signal,
    })
    if (typeof window !== 'undefined' && window.geotronOffline?.saveOfflineSpatialReport && res) {
      window.geotronOffline.saveOfflineSpatialReport(eventId, res).catch(() => {})
    }
    return res
  } catch (err) {
    if (isOfflineFallbackError(err) && typeof window !== 'undefined' && window.geotronOffline?.getOfflineSpatialReport) {
      const cached = await window.geotronOffline.getOfflineSpatialReport(eventId)
      if (cached) return cached
    }
    throw err
  }
}

/**
 * Membuka bungkus respons my-location: {data:{...}} (bentuk MAGMA) atau
 * objek polos. Zona yang null dibiarkan null — UI menampilkannya sebagai
 * 'di luar zona terpetakan', sesuai makna respons resminya.
 */
export function unwrapLocationContext(response) {
  const data = response?.data ?? response
  return data && typeof data === 'object' ? data : null
}
