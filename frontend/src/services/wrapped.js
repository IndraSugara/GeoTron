import { getJson } from './apiClient.js'

export function fetchWrappedSummary(filters = {}, { signal } = {}) {
  return getJson('/geofact/summary', { params: filters, signal })
}

export function fetchWrappedOverview(filters = {}, { signal } = {}) {
  return getJson('/geofact/overview', { params: filters, signal })
}

export function fetchWrappedEarthquake(filters = {}, { signal } = {}) {
  return getJson('/geofact/earthquake', { params: filters, signal })
}

export function fetchWrappedVolcano(filters = {}, { signal } = {}) {
  return getJson('/geofact/volcano', { params: filters, signal })
}

export function fetchWrappedGroundMovement(filters = {}, { signal } = {}) {
  return getJson('/geofact/ground-movement', { params: filters, signal })
}

export function fetchWrappedGeography(filters = {}, { signal } = {}) {
  return getJson('/geofact/geography', { params: filters, signal })
}

export function fetchWrappedTimeline(filters = {}, { signal } = {}) {
  return getJson('/geofact/timeline', { params: filters, signal })
}

export function fetchWrappedInsights(filters = {}, { signal } = {}) {
  return getJson('/geofact/insights', { params: filters, signal })
}
