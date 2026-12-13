/**
 * Jembatan UI ke modul offline-first GeoTron (Service Worker + IndexedDB).
 */
import {
  clearAllOfflineData as clearAllInternal,
  evaluateFreshness as evaluateFreshnessInternal,
  getAllOfflineEvents as getAllOfflineEventsInternal,
  getOfflineStatus as getStatusInternal,
  getSyncHistory as getSyncHistoryInternal,
  initOfflineModule,
  subscribeOfflineChanges as subscribeInternal,
  syncSavedAreas as syncInternal,
  syncSingleArea as syncSingleAreaInternal,
} from './offlineModule.js'

export class OfflineModuleUnavailable extends Error {
  constructor() {
    super('Modul offline belum tersedia pada browser ini.')
    this.name = 'OfflineModuleUnavailable'
  }
}

export function isOfflineModuleAvailable() {
  if (typeof window === 'undefined') return false
  initOfflineModule()
  return Boolean(window.geotronOffline)
}

export async function listSavedAreas() {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return window.geotronOffline.listSavedAreas()
}

export async function downloadArea(areaPayload) {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return window.geotronOffline.downloadArea(areaPayload)
}

export async function removeSavedArea(areaId) {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return window.geotronOffline.removeSavedArea(areaId)
}

export async function getLastSyncTime() {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return window.geotronOffline.getLastSyncTime()
}

export async function syncSavedAreas(options) {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return syncInternal(options)
}

export async function syncSingleArea(areaId, options) {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return syncSingleAreaInternal(areaId, options)
}

export async function getAllOfflineEvents() {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return getAllOfflineEventsInternal()
}

export async function clearAllOfflineData() {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return clearAllInternal()
}

export async function getOfflineStatus() {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return getStatusInternal()
}

export function subscribeOfflineChanges(listener) {
  return subscribeInternal(listener)
}

export async function getSyncHistory() {
  if (!isOfflineModuleAvailable()) throw new OfflineModuleUnavailable()
  return getSyncHistoryInternal()
}

/** Murni perhitungan umur data lokal; aman dipanggil tanpa modul aktif. */
export function evaluateFreshness(isoTimestamp) {
  return evaluateFreshnessInternal(isoTimestamp)
}
