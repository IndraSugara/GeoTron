/**
 * Util format tampilan. Semua bersifat presentasi, tidak mengubah makna data.
 */

/** Menghapus tag HTML dari teks laporan resmi untuk dirender sebagai teks polos. */
export function stripHtml(html) {
  if (typeof html !== 'string') return null
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&deg;/g, '°')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > 0 ? text : null
}

export function formatDateTime(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

export function formatCoordinate(latitude, longitude) {
  if (latitude === null || latitude === undefined) return '-'
  if (longitude === null || longitude === undefined) return '-'
  const lat = Number(latitude)
  const lng = Number(longitude)
  if (Number.isNaN(lat) || Number.isNaN(lng)) return '-'
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}

/**
 * Waktu relatif sederhana untuk penanda 'diambil x menit lalu'.
 * `reference` dapat diisi timestamp render terakhir agar teks ikut
 * diperbarui saat komponen melakukan re-render berkala.
 */
export function formatRelativeTime(value, reference = Date.now()) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const diffMs = reference - date.getTime()
  const minutes = Math.round(diffMs / 60000)
  if (minutes < 1) return 'baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  return `${Math.round(hours / 24)} hari lalu`
}
