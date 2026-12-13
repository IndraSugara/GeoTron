import { AppError } from '../utils/errors.js'
import { collectWrappedDataset } from './wrappedCollector.js'

const INSUFFICIENT_MESSAGE = 'Data tidak mencukupi untuk menghasilkan insight ini'

const VALID_CATEGORIES = new Set([
  'all',
  'earthquake',
  'eruption',
  'ground_movement',
  'press_release',
  'vona',
])

const CATEGORY_LABELS = {
  earthquake: 'Kajian Gempa Bumi',
  eruption: 'Kejadian Letusan (VEN)',
  ground_movement: 'Gerakan Tanah',
  press_release: 'Laporan Khusus / Press Release',
  vona: 'Notifikasi Penerbangan (VONA)',
}

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

function validateDate(value, name) {
  if (value === undefined || value === null || value === '') return null
  const str = String(value).trim()
  const parsed = Date.parse(`${str}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str) || Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== str) {
    throw new AppError(400, 'INVALID_QUERY', `${name} must use YYYY-MM-DD format.`)
  }
  return str
}

export function parseWrappedQuery(query = {}) {
  const rawCategory = query.category ? String(query.category).trim() : 'all'
  if (!VALID_CATEGORIES.has(rawCategory)) {
    throw new AppError(400, 'INVALID_QUERY', `category must be one of: ${[...VALID_CATEGORIES].join(', ')}.`)
  }

  let year = query.year ? String(query.year).trim() : 'all'
  if (year !== 'all') {
    if (!/^\d{4}$/.test(year)) {
      throw new AppError(400, 'INVALID_QUERY', 'year must be a 4-digit year or "all".')
    }
    const yearNum = Number(year)
    if (yearNum < 2000 || yearNum > 2100) {
      throw new AppError(400, 'INVALID_QUERY', 'year must be between 2000 and 2100.')
    }
  }

  let startDate = validateDate(query.start_date, 'start_date')
  let endDate = validateDate(query.end_date, 'end_date')
  if (year !== 'all' && !startDate && !endDate) {
    startDate = `${year}-01-01`
    endDate = `${year}-12-31`
  }
  if (startDate && endDate && endDate < startDate) {
    throw new AppError(400, 'INVALID_QUERY', 'end_date must be on or after start_date.')
  }

  const volcanoCode = query.volcano ? String(query.volcano).trim().toUpperCase().slice(0, 12) : null
  const force = query.refresh === '1' || query.refresh === 'true'

  let periodDays = 30
  if (startDate && endDate) {
    const diff = Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000) + 1
    periodDays = Math.max(1, Math.min(diff, 365))
  }

  const label = startDate && endDate
    ? year !== 'all' && startDate === `${year}-01-01` && endDate === `${year}-12-31`
      ? `Tahun ${year}`
      : `${startDate} s.d. ${endDate}`
    : startDate
      ? `Sejak ${startDate}`
      : endDate
        ? `Hingga ${endDate}`
        : 'Seluruh Periode Tersedia'

  return {
    year,
    startDate,
    endDate,
    category: rawCategory,
    volcanoCode,
    periodDays,
    force,
    period: {
      year,
      start_date: startDate,
      end_date: endDate,
      category: rawCategory,
      volcano: volcanoCode,
      label,
    },
  }
}

function inDateRange(tsObj, startDate, endDate) {
  if (!startDate && !endDate) return true
  const day = tsObj?.wib_date
  if (!day) return false
  if (startDate && day < startDate) return false
  if (endDate && day > endDate) return false
  return true
}

function formatMonthLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym ?? '-'
  const [y, m] = ym.split('-')
  const idx = Number(m) - 1
  return `${MONTH_NAMES_ID[idx] ?? m} ${y}`
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function buildCompleteness(sourceMeta, extraNote = null) {
  if (!sourceMeta) {
    return {
      status: 'unavailable',
      retrieved_records: 0,
      total_available_api: null,
      pages_fetched: 0,
      total_pages: 0,
      is_complete: false,
      note: extraNote ?? 'Sumber data belum tersedia.',
    }
  }
  const status = sourceMeta.status === 'unavailable'
    ? 'unavailable'
    : sourceMeta.is_complete === false || sourceMeta.status === 'partial' || sourceMeta.status === 'stale'
      ? 'partial'
      : 'complete'

  let note = extraNote
  if (!note) {
    if (status === 'unavailable') {
      note = sourceMeta.error?.message ?? 'Endpoint MAGMA tidak tersedia saat ini.'
    } else if (status === 'partial') {
      note = sourceMeta.total_available_api !== null && sourceMeta.total_available_api !== undefined
        ? `Menggunakan ${sourceMeta.retrieved_records} catatan terambil dari ${sourceMeta.total_available_api} total catatan pada API (${sourceMeta.pages_fetched}/${sourceMeta.total_pages} halaman).`
        : `Dataset sebagian (${sourceMeta.pages_fetched} halaman terambil).`
    } else {
      note = 'Seluruh halaman untuk cakupan yang diminta berhasil dimuat.'
    }
  }

  return {
    status,
    retrieved_records: sourceMeta.retrieved_records ?? 0,
    total_available_api: sourceMeta.total_available_api ?? null,
    pages_fetched: sourceMeta.pages_fetched ?? 0,
    total_pages: sourceMeta.total_pages ?? 0,
    is_complete: Boolean(sourceMeta.is_complete),
    note,
  }
}

function combineCompleteness(metas) {
  const valid = metas.filter(Boolean)
  if (valid.length === 0 || valid.every((m) => m.status === 'unavailable')) {
    return buildCompleteness(null, 'Seluruh sumber yang relevan sedang tidak tersedia.')
  }
  const anyPartial = valid.some((m) => m.status !== 'ok' || m.is_complete === false)
  const retrieved = valid.reduce((sum, m) => sum + (m.retrieved_records ?? 0), 0)
  return {
    status: anyPartial ? 'partial' : 'complete',
    retrieved_records: retrieved,
    total_available_api: null,
    pages_fetched: valid.reduce((sum, m) => sum + (m.pages_fetched ?? 0), 0),
    total_pages: valid.reduce((sum, m) => sum + (m.total_pages ?? 0), 0),
    is_complete: !anyPartial,
    note: anyPartial
      ? 'Sebagian sumber bersifat parsial (dibatasi paginasi atau rentang cache); angka mencerminkan catatan yang berhasil diambil.'
      : 'Seluruh sumber dalam cakupan ini lengkap.',
  }
}

function makeInsight({
  id,
  title,
  explanation,
  value = null,
  formattedValue = null,
  unit = null,
  period,
  source,
  retrievedAt,
  completeness,
  insufficient = false,
  context = null,
}) {
  return {
    id,
    title,
    explanation,
    value: insufficient ? null : value,
    formatted_value: insufficient ? INSUFFICIENT_MESSAGE : (formattedValue ?? (value !== null && value !== undefined ? String(value) : null)),
    unit: insufficient ? null : unit,
    period,
    source,
    retrieved_at: retrievedAt,
    completeness,
    insufficient,
    message: insufficient ? INSUFFICIENT_MESSAGE : null,
    context,
  }
}

function filterDataset(dataset, parsedQuery) {
  const { startDate, endDate, category, volcanoCode } = parsedQuery
  const allow = (cat) => category === 'all' || category === cat

  const earthquakes = allow('earthquake') && !volcanoCode
    ? dataset.earthquakes.filter((r) => inDateRange(r.event_time, startDate, endDate))
    : []

  const eruptions = allow('eruption')
    ? dataset.eruptions.filter(
        (r) => inDateRange(r.event_time, startDate, endDate) && (!volcanoCode || r.volcano_code === volcanoCode),
      )
    : []

  const vona = allow('vona')
    ? dataset.vona.filter(
        (r) => inDateRange(r.event_time, startDate, endDate) && (!volcanoCode || r.volcano_code === volcanoCode),
      )
    : []

  const groundMovements = allow('ground_movement') && !volcanoCode
    ? dataset.ground_movements.filter((r) => inDateRange(r.event_time, startDate, endDate))
    : []

  const pressReleases = allow('press_release')
    ? dataset.press_releases.filter(
        (r) => inDateRange(r.published_time, startDate, endDate) && (!volcanoCode || r.volcano_code === volcanoCode),
      )
    : []

  const yearSet = new Set()
  for (const r of dataset.earthquakes) if (r.event_time?.year) yearSet.add(r.event_time.year)
  for (const r of dataset.eruptions) if (r.event_time?.year) yearSet.add(r.event_time.year)
  for (const r of dataset.vona) if (r.event_time?.year) yearSet.add(r.event_time.year)
  for (const r of dataset.ground_movements) if (r.event_time?.year) yearSet.add(r.event_time.year)
  for (const r of dataset.press_releases) if (r.published_time?.year) yearSet.add(r.published_time.year)

  const availableYears = [...yearSet].sort((a, b) => b - a)

  return {
    earthquakes,
    eruptions,
    vona,
    groundMovements,
    pressReleases,
    availableYears,
  }
}

export function buildOverviewSection(dataset, filtered, parsedQuery) {
  const { period } = parsedQuery
  const retrievedAt = dataset.fetched_at
  const categories = [
    {
      key: 'eruption',
      label: CATEGORY_LABELS.eruption,
      count: filtered.eruptions.length,
      total_available_api: dataset.sources.eruption?.total_available_api ?? null,
      completeness: buildCompleteness(dataset.sources.eruption),
    },
    {
      key: 'earthquake',
      label: CATEGORY_LABELS.earthquake,
      count: filtered.earthquakes.length,
      total_available_api: dataset.sources.earthquake?.total_available_api ?? null,
      completeness: buildCompleteness(dataset.sources.earthquake),
    },
    {
      key: 'ground_movement',
      label: CATEGORY_LABELS.ground_movement,
      count: filtered.groundMovements.length,
      total_available_api: dataset.sources.ground_movement?.total_available_api ?? null,
      completeness: buildCompleteness(dataset.sources.ground_movement),
    },
    {
      key: 'vona',
      label: CATEGORY_LABELS.vona,
      count: filtered.vona.length,
      total_available_api: dataset.sources.vona?.total_available_api ?? null,
      completeness: buildCompleteness(dataset.sources.vona),
    },
    {
      key: 'press_release',
      label: CATEGORY_LABELS.press_release,
      count: filtered.pressReleases.length,
      total_available_api: dataset.sources.press_release?.total_available_api ?? null,
      completeness: buildCompleteness(dataset.sources.press_release),
    },
  ]

  const totalRetrieved = categories.reduce((sum, c) => sum + c.count, 0)
  const volcanoCount = dataset.volcanoes.length
  const ranked = [...categories].sort((a, b) => b.count - a.count)
  const top = ranked[0]
  const activeRanked = ranked.map((item) => ({
    ...item,
    percentage: totalRetrieved > 0 ? Number(((item.count / totalRetrieved) * 100).toFixed(1)) : 0,
  }))

  const overviewInsight = makeInsight({
    id: 'overview-total',
    title: 'Ikhtisar Catatan Geohazard Terambil',
    explanation: 'Jumlah catatan resmi yang berhasil diambil dari MAGMA Open API v2 untuk periode yang dipilih (bukan klaim jumlah seluruh kejadian nasional apabila paginasi bersifat parsial).',
    value: totalRetrieved,
    formattedValue: totalRetrieved.toLocaleString('id-ID'),
    unit: 'catatan',
    period,
    source: 'MAGMA v2 (VEN, Gempa, Gerakan Tanah, VONA, Press Release, Volcano List)',
    retrievedAt,
    completeness: combineCompleteness([
      dataset.sources.eruption,
      dataset.sources.earthquake,
      dataset.sources.ground_movement,
      dataset.sources.vona,
      dataset.sources.press_release,
    ]),
    insufficient: totalRetrieved === 0 && volcanoCount === 0,
  })

  const topCategoryInsight = makeInsight({
    id: 'top-category',
    title: 'Kategori dengan Catatan Terbanyak',
    explanation: 'Kategori dengan volume catatan tertinggi pada dataset yang diambil untuk periode ini. Peringkat hanya mencerminkan jumlah catatan publikasi, bukan tingkat bahaya.',
    value: top?.count ?? 0,
    formattedValue: top && totalRetrieved > 0 ? `${top.label} (${top.count.toLocaleString('id-ID')})` : null,
    unit: 'catatan',
    period,
    source: 'MAGMA v2 (VEN, Gempa, Gerakan Tanah, VONA, Press Release)',
    retrievedAt,
    completeness: overviewInsight.completeness,
    insufficient: totalRetrieved === 0 || !top || top.count === 0,
    context: {
      winner: activeRanked[0] ?? null,
      ranking: activeRanked,
    },
  })

  return {
    overview: {
      insight: overviewInsight,
      total_records_retrieved: totalRetrieved,
      volcano_list_count: volcanoCount,
      var_latest_count: dataset.var_reports.length,
      visual_cameras_total: dataset.visual_cameras.total,
      categories: activeRanked,
      dashboard_statistics: dataset.dashboard_statistics
        ? {
            period_days: parsedQuery.periodDays,
            var: dataset.dashboard_statistics.var ?? null,
            ven: dataset.dashboard_statistics.ven ?? null,
            vona: dataset.dashboard_statistics.vona ?? null,
            note: 'Ringkasan resmi endpoint /api/v2/geohazard-dashboard/statistics (terpisah dari agregasi halaman historis).',
          }
        : null,
      dashboard_rektek: dataset.dashboard_rektek ?? null,
    },
    top_category: {
      insight: topCategoryInsight,
      total_records: totalRetrieved,
      ranking: activeRanked,
    },
  }
}

export function buildGeographySection(dataset, filtered, parsedQuery) {
  const { period } = parsedQuery
  const retrievedAt = dataset.fetched_at
  const regionMap = new Map()

  const addRegionHit = (province, category, lat, lng) => {
    if (!province) return
    const entry = regionMap.get(province) ?? {
      region: province,
      count: 0,
      breakdown: { eruption: 0, ground_movement: 0, vona: 0, press_release: 0 },
      latSum: 0,
      lngSum: 0,
      coordCount: 0,
    }
    entry.count += 1
    entry.breakdown[category] = (entry.breakdown[category] ?? 0) + 1
    if (lat !== null && lng !== null) {
      entry.latSum += lat
      entry.lngSum += lng
      entry.coordCount += 1
    }
    regionMap.set(province, entry)
  }

  for (const r of filtered.eruptions) addRegionHit(r.province, 'eruption', r.latitude, r.longitude)
  for (const r of filtered.groundMovements) addRegionHit(r.province, 'ground_movement', r.latitude, r.longitude)
  for (const r of filtered.vona) addRegionHit(r.province, 'vona', r.latitude, r.longitude)
  for (const r of filtered.pressReleases) addRegionHit(r.province, 'press_release', null, null)

  const totalRegionTagged = [...regionMap.values()].reduce((sum, r) => sum + r.count, 0)
  const topRegions = [...regionMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((entry) => ({
      region: entry.region,
      count: entry.count,
      percentage: totalRegionTagged > 0 ? Number(((entry.count / totalRegionTagged) * 100).toFixed(1)) : 0,
      breakdown: entry.breakdown,
      center: entry.coordCount > 0
        ? {
            latitude: Number((entry.latSum / entry.coordCount).toFixed(4)),
            longitude: Number((entry.lngSum / entry.coordCount).toFixed(4)),
          }
        : null,
    }))

  // Lokasi gempa dilaporkan sebagai string 'lokasi' di MAGMA (bukan kolom provinsi resmi)
  const eqLocationCounts = new Map()
  for (const eq of filtered.earthquakes) {
    if (!eq.location) continue
    const existing = eqLocationCounts.get(eq.location) ?? { location: eq.location, count: 0, latitude: eq.latitude, longitude: eq.longitude }
    existing.count += 1
    if (existing.latitude === null && eq.latitude !== null) {
      existing.latitude = eq.latitude
      existing.longitude = eq.longitude
    }
    eqLocationCounts.set(eq.location, existing)
  }
  const topEarthquakeLocations = [...eqLocationCounts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)

  const volcanoProvCounts = new Map()
  for (const v of dataset.volcanoes) {
    if (!v.province) continue
    volcanoProvCounts.set(v.province, (volcanoProvCounts.get(v.province) ?? 0) + 1)
  }
  const topVolcanoProvinces = [...volcanoProvCounts.entries()]
    .map(([province, count]) => ({ province, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)

  // Titik koordinat untuk peta 3D GeoTron
  const mapPoints = [
    ...filtered.eruptions.filter((r) => r.latitude !== null && r.longitude !== null).map((r) => ({
      id: `eruption:${r.id}`,
      domain: 'eruption',
      domainLabel: 'Letusan Gunung Api',
      title: r.volcano_name ? `Erupsi G. ${r.volcano_name}` : 'Letusan Gunung Api',
      lokasi: r.province ?? r.volcano_name ?? '-',
      latitude: r.latitude,
      longitude: r.longitude,
      occurredAt: r.event_time?.utc_iso ?? null,
      officialStatus: r.official_status ?? null,
      sourceUrl: r.share_url,
    })),
    ...filtered.earthquakes.filter((r) => r.latitude !== null && r.longitude !== null).map((r) => ({
      id: `earthquake:${r.id}`,
      domain: 'earthquake',
      domainLabel: 'Gempa Bumi',
      title: r.title ?? `Gempa M ${r.magnitude ?? '-'}`,
      lokasi: r.location ?? r.nearest_city ?? '-',
      latitude: r.latitude,
      longitude: r.longitude,
      magnitude: r.magnitude,
      kedalaman: r.depth_km,
      occurredAt: r.event_time?.utc_iso ?? null,
      sourceUrl: r.share_url,
    })),
    ...filtered.groundMovements.filter((r) => r.latitude !== null && r.longitude !== null).map((r) => ({
      id: `ground_movement:${r.id}`,
      domain: 'ground_movement',
      domainLabel: 'Gerakan Tanah',
      title: r.title ?? 'Laporan Gerakan Tanah',
      lokasi: [r.regency, r.province].filter(Boolean).join(', ') || '-',
      latitude: r.latitude,
      longitude: r.longitude,
      occurredAt: r.event_time?.utc_iso ?? null,
      sourceUrl: r.share_url,
    })),
  ].slice(0, 250)

  const completeness = combineCompleteness([
    dataset.sources.volcano_list,
    dataset.sources.eruption,
    dataset.sources.ground_movement,
    dataset.sources.vona,
    dataset.sources.earthquake,
  ])

  const insight = makeInsight({
    id: 'geography-spotlight',
    title: 'Sorotan Wilayah Berdasar Atribut Provinsi Resmi',
    explanation: 'Peringkat provinsi disusun hanya dari catatan yang memiliki atribut wilayah resmi pada respons API (gerakan tanah dan gunung api terpetakan). Lokasi gempa ditampilkan terpisah sesuai field lokasi MAGMA.',
    value: topRegions[0]?.count ?? 0,
    formattedValue: topRegions[0] ? `${topRegions[0].region} (${topRegions[0].count} catatan)` : null,
    unit: 'catatan',
    period,
    source: 'MAGMA v2 (Volcano List, VEN, VONA, Gerakan Tanah, Gempa Bumi)',
    retrievedAt,
    completeness,
    insufficient: topRegions.length === 0,
    context: { top_regions: topRegions },
  })

  return {
    insight,
    total_region_tagged_records: totalRegionTagged,
    top_regions: topRegions,
    top_earthquake_locations: topEarthquakeLocations,
    top_volcano_provinces: topVolcanoProvinces,
    map_points: mapPoints,
  }
}

export function buildTimelineSection(dataset, filtered, parsedQuery) {
  const { period } = parsedQuery
  const retrievedAt = dataset.fetched_at
  const monthBuckets = new Map()
  const yearBuckets = new Map()

  const addTimeHit = (tsObj, category) => {
    if (!tsObj?.month) return
    const key = tsObj.month
    const bucket = monthBuckets.get(key) ?? {
      month: key,
      label: formatMonthLabel(key),
      total: 0,
      earthquake: 0,
      eruption: 0,
      ground_movement: 0,
      vona: 0,
      press_release: 0,
    }
    bucket.total += 1
    bucket[category] = (bucket[category] ?? 0) + 1
    monthBuckets.set(key, bucket)

    const yearKey = String(tsObj.year)
    const yBucket = yearBuckets.get(yearKey) ?? {
      year: tsObj.year,
      total: 0,
      earthquake: 0,
      eruption: 0,
      ground_movement: 0,
      vona: 0,
      press_release: 0,
    }
    yBucket.total += 1
    yBucket[category] = (yBucket[category] ?? 0) + 1
    yearBuckets.set(yearKey, yBucket)
  }

  for (const r of filtered.earthquakes) addTimeHit(r.event_time, 'earthquake')
  for (const r of filtered.eruptions) addTimeHit(r.event_time, 'eruption')
  for (const r of filtered.groundMovements) addTimeHit(r.event_time, 'ground_movement')
  for (const r of filtered.vona) addTimeHit(r.event_time, 'vona')
  for (const r of filtered.pressReleases) addTimeHit(r.published_time, 'press_release')

  const monthlySeries = [...monthBuckets.values()].sort((a, b) => a.month.localeCompare(b.month))
  const yearlyComparison = [...yearBuckets.values()].sort((a, b) => a.year - b.year)

  const sortedByTotal = [...monthlySeries].sort((a, b) => b.total - a.total)
  const highestMonth = sortedByTotal[0] ?? null
  const lowestMonth = sortedByTotal.length > 0 ? sortedByTotal[sortedByTotal.length - 1] : null

  const completeness = combineCompleteness([
    dataset.sources.eruption,
    dataset.sources.earthquake,
    dataset.sources.ground_movement,
    dataset.sources.vona,
    dataset.sources.press_release,
  ])

  const insight = makeInsight({
    id: 'timeline-peak-month',
    title: 'Distribusi Bulanan Catatan (Zona Waktu WIB)',
    explanation: 'Menunjukkan distribusi waktu catatan yang dipublikasikan/diambil dalam dataset (zona waktu WIB +07:00, timestamp asli dipertahankan). Ini bukan prediksi atau pola musiman kejadian alam.',
    value: highestMonth?.total ?? 0,
    formattedValue: highestMonth ? `${highestMonth.label} (${highestMonth.total} catatan)` : null,
    unit: 'catatan',
    period,
    source: 'MAGMA v2 (VEN, Gempa, Gerakan Tanah, VONA, Press Release)',
    retrievedAt,
    completeness,
    insufficient: monthlySeries.length === 0,
    context: {
      highest_month: highestMonth,
      lowest_month: lowestMonth,
      has_multi_year: yearlyComparison.length > 1,
    },
  })

  return {
    insight,
    timezone_display: 'Asia/Jakarta (WIB, UTC+7)',
    methodology_note: 'Distribusi ini mencerminkan jumlah catatan yang terambil/terpublikasi pada dataset MAGMA, bukan prediksi atau pola bahaya musiman.',
    highest_month: highestMonth,
    lowest_month: lowestMonth,
    monthly_series: monthlySeries,
    yearly_comparison: yearlyComparison,
  }
}

export function buildEarthquakeSection(dataset, filtered, parsedQuery) {
  const { period } = parsedQuery
  const retrievedAt = dataset.fetched_at
  const quakes = filtered.earthquakes
  const completeness = buildCompleteness(dataset.sources.earthquake)

  const withMag = quakes.filter((q) => q.magnitude !== null)
  const withDepth = quakes.filter((q) => q.depth_km !== null)
  const withCoords = quakes.filter((q) => q.latitude !== null && q.longitude !== null)

  const highestMag = withMag.length > 0
    ? [...withMag].sort((a, b) => b.magnitude - a.magnitude)[0]
    : null
  const deepest = withDepth.length > 0
    ? [...withDepth].sort((a, b) => b.depth_km - a.depth_km)[0]
    : null
  const shallowest = withDepth.length > 0
    ? [...withDepth].sort((a, b) => a.depth_km - b.depth_km)[0]
    : null

  const locFreq = new Map()
  for (const q of quakes) {
    if (!q.location) continue
    const item = locFreq.get(q.location) ?? { location: q.location, count: 0, sample: q }
    item.count += 1
    locFreq.set(q.location, item)
  }
  const mostFrequentLocation = [...locFreq.values()].sort((a, b) => b.count - a.count)[0] ?? null

  const avgEligible = withMag.length >= 3 && quakes.length > 0 && withMag.length / quakes.length >= 0.5
  const averageMagnitude = avgEligible
    ? Number((withMag.reduce((sum, q) => sum + q.magnitude, 0) / withMag.length).toFixed(2))
    : null

  const tsunamiChecked = quakes.filter((q) => q.tsunami_potential !== null)
  const tsunamiPotentialCount = tsunamiChecked.filter((q) => q.tsunami_potential === true).length

  const mmiMap = new Map()
  for (const q of quakes) {
    if (!q.intensity_mmi) continue
    mmiMap.set(q.intensity_mmi, (mmiMap.get(q.intensity_mmi) ?? 0) + 1)
  }
  const mmiDistribution = [...mmiMap.entries()]
    .map(([intensity, count]) => ({ intensity, count }))
    .sort((a, b) => b.count - a.count)

  let farthestPair = null
  if (withCoords.length >= 2) {
    let maxDist = -1
    let pairA = null
    let pairB = null
    const capped = withCoords.slice(0, 120)
    for (let i = 0; i < capped.length; i += 1) {
      for (let j = i + 1; j < capped.length; j += 1) {
        const d = haversineKm(capped[i].latitude, capped[i].longitude, capped[j].latitude, capped[j].longitude)
        if (d > maxDist) {
          maxDist = d
          pairA = capped[i]
          pairB = capped[j]
        }
      }
    }
    if (pairA && pairB && maxDist > 0) {
      farthestPair = {
        distance_km: Math.round(maxDist),
        first: {
          id: pairA.id,
          title: pairA.title,
          location: pairA.location,
          magnitude: pairA.magnitude,
          latitude: pairA.latitude,
          longitude: pairA.longitude,
          event_time: pairA.event_time?.wib_iso ?? null,
        },
        second: {
          id: pairB.id,
          title: pairB.title,
          location: pairB.location,
          magnitude: pairB.magnitude,
          latitude: pairB.latitude,
          longitude: pairB.longitude,
          event_time: pairB.event_time?.wib_iso ?? null,
        },
      }
    }
  }

  const serializeQuake = (q) => q ? ({
    id: q.id,
    title: q.title,
    magnitude: q.magnitude,
    depth_km: q.depth_km,
    location: q.location,
    nearest_city: q.nearest_city,
    latitude: q.latitude,
    longitude: q.longitude,
    event_time_wib: q.event_time?.wib_iso ?? null,
    original_timestamp: q.event_time?.original_timestamp ?? null,
    original_timezone: q.event_time?.original_timezone ?? null,
    tsunami_potential: q.tsunami_potential,
    intensity_mmi: q.intensity_mmi,
    share_url: q.share_url,
  }) : null

  return {
    total_records: quakes.length,
    completeness,
    highest_magnitude: makeInsight({
      id: 'eq-highest-magnitude',
      title: 'Magnitudo Tertinggi dalam Dataset',
      explanation: 'Catatan kajian gempa dengan nilai magnitudo numerik tertinggi pada periode yang dipilih (statistik deskriptif, bukan skor bahaya).',
      value: highestMag?.magnitude ?? null,
      formattedValue: highestMag ? `M ${highestMag.magnitude}` : null,
      unit: 'M',
      period,
      source: '/api/v2/earthquake-tsunami',
      retrievedAt,
      completeness,
      insufficient: !highestMag,
      context: serializeQuake(highestMag),
    }),
    deepest_hypocenter: makeInsight({
      id: 'eq-deepest-hypocenter',
      title: 'Hiposenter Terdalam',
      explanation: 'Catatan kajian gempa dengan kedalaman hiposenter terbesar yang dilaporkan.',
      value: deepest?.depth_km ?? null,
      formattedValue: deepest ? `${deepest.depth_km} km` : null,
      unit: 'km',
      period,
      source: '/api/v2/earthquake-tsunami',
      retrievedAt,
      completeness,
      insufficient: !deepest,
      context: serializeQuake(deepest),
    }),
    shallowest_hypocenter: makeInsight({
      id: 'eq-shallowest-hypocenter',
      title: 'Hiposenter Terdangkal',
      explanation: 'Catatan kajian gempa dengan kedalaman hiposenter terkecil yang dilaporkan.',
      value: shallowest?.depth_km ?? null,
      formattedValue: shallowest ? `${shallowest.depth_km} km` : null,
      unit: 'km',
      period,
      source: '/api/v2/earthquake-tsunami',
      retrievedAt,
      completeness,
      insufficient: !shallowest,
      context: serializeQuake(shallowest),
    }),
    average_magnitude: makeInsight({
      id: 'eq-average-magnitude',
      title: 'Rata-Rata Magnitudo Sampel',
      explanation: 'Rata-rata aritmetika magnitudo dari catatan kajian gempa (hanya dihitung bila minimal 3 catatan bermagnitudo dan kelengkapan sampel >= 50%).',
      value: averageMagnitude,
      formattedValue: averageMagnitude !== null ? `M ${averageMagnitude}` : null,
      unit: 'M',
      period,
      source: '/api/v2/earthquake-tsunami',
      retrievedAt,
      completeness,
      insufficient: !avgEligible,
      context: { sample_size: withMag.length, total_records: quakes.length },
    }),
    most_frequent_location: makeInsight({
      id: 'eq-frequent-location',
      title: 'Lokasi Kajian Gempa Paling Sering Muncul',
      explanation: 'Nama wilayah (field lokasi) yang paling sering tercatat pada daftar kajian gempa.',
      value: mostFrequentLocation?.count ?? null,
      formattedValue: mostFrequentLocation ? `${mostFrequentLocation.location} (${mostFrequentLocation.count} catatan)` : null,
      unit: 'catatan',
      period,
      source: '/api/v2/earthquake-tsunami',
      retrievedAt,
      completeness,
      insufficient: !mostFrequentLocation,
      context: mostFrequentLocation ? {
        location: mostFrequentLocation.location,
        count: mostFrequentLocation.count,
        sample: serializeQuake(mostFrequentLocation.sample),
      } : null,
    }),
    tsunami_potential: makeInsight({
      id: 'eq-tsunami-potential',
      title: 'Catatan Berpotensi Tsunami Resmi',
      explanation: 'Jumlah catatan kajian gempa dengan flag resmi berpotensi_tsunami = true dari MAGMA.',
      value: tsunamiPotentialCount,
      formattedValue: tsunamiChecked.length > 0 ? `${tsunamiPotentialCount} dari ${tsunamiChecked.length} catatan` : null,
      unit: 'catatan',
      period,
      source: '/api/v2/earthquake-tsunami',
      retrievedAt,
      completeness,
      insufficient: tsunamiChecked.length === 0,
      context: {
        flagged_true: tsunamiPotentialCount,
        checked_records: tsunamiChecked.length,
      },
    }),
    mmi_distribution: {
      insufficient: mmiDistribution.length === 0,
      message: mmiDistribution.length === 0 ? INSUFFICIENT_MESSAGE : null,
      items: mmiDistribution,
    },
    farthest_pair: farthestPair,
  }
}

export function buildVolcanoSection(dataset, filtered, parsedQuery) {
  const { period } = parsedQuery
  const retrievedAt = dataset.fetched_at
  const volcanoes = dataset.volcanoes
  const withElev = volcanoes.filter((v) => v.elevation_m !== null)
  const highestVolcano = withElev.length > 0 ? [...withElev].sort((a, b) => b.elevation_m - a.elevation_m)[0] : null
  const lowestVolcano = withElev.length > 0 ? [...withElev].sort((a, b) => a.elevation_m - b.elevation_m)[0] : null

  const statusDist = dataset.volcano_status.map((g) => ({
    level: g.level,
    status: g.status,
    count: g.count,
    volcanoes: g.volcanoes,
  }))

  // Agregasi historis VEN (terpisah dari status aktivitas resmi saat ini)
  const eruptionByVolcano = new Map()
  for (const er of filtered.eruptions) {
    const key = er.volcano_code ?? er.volcano_name
    if (!key) continue
    const entry = eruptionByVolcano.get(key) ?? {
      code: er.volcano_code,
      name: er.volcano_name ?? key,
      province: er.province,
      count: 0,
      latitude: er.latitude,
      longitude: er.longitude,
      latest_time: er.event_time?.wib_iso ?? null,
    }
    entry.count += 1
    eruptionByVolcano.set(key, entry)
  }
  const topEruptionVolcanoes = [...eruptionByVolcano.values()].sort((a, b) => b.count - a.count).slice(0, 5)

  // Agregasi historis VONA
  const vonaColorCounts = new Map()
  const vonaByVolcano = new Map()
  for (const vn of filtered.vona) {
    if (vn.cu_code) vonaColorCounts.set(vn.cu_code, (vonaColorCounts.get(vn.cu_code) ?? 0) + 1)
    const key = vn.volcano_code ?? vn.volcano_name
    if (!key) continue
    const entry = vonaByVolcano.get(key) ?? {
      code: vn.volcano_code,
      name: vn.volcano_name ?? key,
      province: vn.province,
      count: 0,
      latitude: vn.latitude,
      longitude: vn.longitude,
    }
    entry.count += 1
    vonaByVolcano.set(key, entry)
  }
  const vonaColors = [...vonaColorCounts.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count)
  const topVonaVolcanoes = [...vonaByVolcano.values()].sort((a, b) => b.count - a.count).slice(0, 5)

  // Press release per gunung api
  const prByVolcano = new Map()
  for (const pr of filtered.pressReleases) {
    const key = pr.volcano_code ?? pr.volcano_name
    if (!key) continue
    const entry = prByVolcano.get(key) ?? { code: pr.volcano_code, name: pr.volcano_name ?? key, count: 0 }
    entry.count += 1
    prByVolcano.set(key, entry)
  }
  const topPressReleaseVolcano = [...prByVolcano.values()].sort((a, b) => b.count - a.count)[0] ?? null

  const listCompleteness = buildCompleteness(dataset.sources.volcano_list)
  const venCompleteness = buildCompleteness(dataset.sources.eruption)
  const vonaCompleteness = buildCompleteness(dataset.sources.vona)

  return {
    current_official_status: {
      note: 'Status aktivitas terkini berasal langsung dari label resmi MAGMA (/volcano/list & /geohazard-dashboard/gunung-api), terpisah dari statistik historis letusan.',
      total_monitored: volcanoes.length,
      latest_var_volcano_count: dataset.var_reports.length,
      visual_cameras_total: dataset.visual_cameras.total,
      activity_level_distribution: statusDist,
      highest_elevation: makeInsight({
        id: 'volcano-highest-elevation',
        title: 'Gunung Api Tertinggi dalam Daftar Resmi',
        explanation: 'Gunung api aktif dengan elevasi puncak tertinggi pada daftar /api/v2/volcano/list.',
        value: highestVolcano?.elevation_m ?? null,
        formattedValue: highestVolcano ? `G. ${highestVolcano.name} (${highestVolcano.elevation_m.toLocaleString('id-ID')} mdpl)` : null,
        unit: 'mdpl',
        period,
        source: '/api/v2/volcano/list',
        retrievedAt,
        completeness: listCompleteness,
        insufficient: !highestVolcano,
        context: highestVolcano,
      }),
      lowest_elevation: makeInsight({
        id: 'volcano-lowest-elevation',
        title: 'Gunung Api Terendah dalam Daftar Resmi',
        explanation: 'Gunung api aktif dengan elevasi terendah pada daftar /api/v2/volcano/list.',
        value: lowestVolcano?.elevation_m ?? null,
        formattedValue: lowestVolcano ? `G. ${lowestVolcano.name} (${lowestVolcano.elevation_m.toLocaleString('id-ID')} mdpl)` : null,
        unit: 'mdpl',
        period,
        source: '/api/v2/volcano/list',
        retrievedAt,
        completeness: listCompleteness,
        insufficient: !lowestVolcano,
        context: lowestVolcano,
      }),
    },
    historical_records: {
      total_eruptions_retrieved: filtered.eruptions.length,
      total_vona_retrieved: filtered.vona.length,
      top_eruption_volcano: makeInsight({
        id: 'volcano-top-eruption',
        title: 'Gunung Api dengan Catatan Erupsi (VEN) Terbanyak',
        explanation: 'Peringkat jumlah laporan letusan (VEN) pada periode dan halaman yang diambil dari MAGMA.',
        value: topEruptionVolcanoes[0]?.count ?? null,
        formattedValue: topEruptionVolcanoes[0] ? `G. ${topEruptionVolcanoes[0].name} (${topEruptionVolcanoes[0].count} laporan)` : null,
        unit: 'laporan',
        period,
        source: '/api/v2/volcano/ven',
        retrievedAt,
        completeness: venCompleteness,
        insufficient: topEruptionVolcanoes.length === 0,
        context: topEruptionVolcanoes[0] ?? null,
      }),
      top_eruption_volcanoes: topEruptionVolcanoes,
      vona_color_distribution: vonaColors,
      top_vona_volcanoes: topVonaVolcanoes,
      vona_completeness: vonaCompleteness,
      top_press_release_volcano: topPressReleaseVolcano,
      dashboard_var_count: dataset.dashboard_statistics?.var ?? null,
    },
  }
}

export function buildGroundMovementSection(dataset, filtered, parsedQuery) {
  const { period } = parsedQuery
  const retrievedAt = dataset.fetched_at
  const records = filtered.groundMovements
  const completeness = buildCompleteness(dataset.sources.ground_movement)

  const provCounts = new Map()
  const regencyCounts = new Map()
  const monthCounts = new Map()

  for (const r of records) {
    if (r.province) {
      const entry = provCounts.get(r.province) ?? { region: r.province, count: 0, latitude: r.latitude, longitude: r.longitude }
      entry.count += 1
      if (entry.latitude === null && r.latitude !== null) {
        entry.latitude = r.latitude
        entry.longitude = r.longitude
      }
      provCounts.set(r.province, entry)
    }
    if (r.regency) {
      const key = `${r.regency}|${r.province ?? ''}`
      const entry = regencyCounts.get(key) ?? { regency: r.regency, province: r.province, count: 0, latitude: r.latitude, longitude: r.longitude }
      entry.count += 1
      regencyCounts.set(key, entry)
    }
    if (r.event_time?.month) {
      const m = r.event_time.month
      const entry = monthCounts.get(m) ?? { month: m, label: formatMonthLabel(m), count: 0 }
      entry.count += 1
      monthCounts.set(m, entry)
    }
  }

  const topProvinces = [...provCounts.values()].sort((a, b) => b.count - a.count).slice(0, 5)
  const topRegencies = [...regencyCounts.values()].sort((a, b) => b.count - a.count).slice(0, 5)
  const monthlyDistribution = [...monthCounts.values()].sort((a, b) => a.month.localeCompare(b.month))

  const sortedByDate = [...records].sort((a, b) => String(b.event_time?.utc_iso ?? '').localeCompare(String(a.event_time?.utc_iso ?? '')))
  const latest = sortedByDate[0] ?? null

  const withVulnerability = records.filter((r) => Boolean(r.vulnerability)).length
  const withRecommendation = records.filter((r) => Boolean(r.recommendation)).length
  const withCoordinates = records.filter((r) => r.latitude !== null && r.longitude !== null).length

  return {
    total_records: records.length,
    completeness,
    top_region_insight: makeInsight({
      id: 'gm-top-region',
      title: 'Provinsi dengan Catatan Gerakan Tanah Terbanyak',
      explanation: 'Dihitung dari field provinsi resmi pada tanggapan/pemeriksaan gerakan tanah yang terambil.',
      value: topProvinces[0]?.count ?? null,
      formattedValue: topProvinces[0] ? `${topProvinces[0].region} (${topProvinces[0].count} laporan)` : null,
      unit: 'laporan',
      period,
      source: '/api/v2/ground-movement',
      retrievedAt,
      completeness,
      insufficient: topProvinces.length === 0,
      context: topProvinces[0] ?? null,
    }),
    top_provinces: topProvinces,
    top_regencies: topRegencies,
    monthly_distribution: monthlyDistribution,
    latest_investigation: latest ? {
      id: latest.id,
      title: latest.title,
      province: latest.province,
      regency: latest.regency,
      district: latest.district,
      village: latest.village,
      reporter: latest.reporter,
      latitude: latest.latitude,
      longitude: latest.longitude,
      event_time_wib: latest.event_time?.wib_iso ?? null,
      updated_time_wib: latest.updated_time?.wib_iso ?? null,
      share_url: latest.share_url,
    } : null,
    reported_attributes_summary: {
      note: 'Ringkasan ketersediaan field pada respons API (tanpa mengarang angka korban atau kerusakan yang tidak tersedia di endpoint daftar).',
      with_vulnerability_text: withVulnerability,
      with_recommendation_text: withRecommendation,
      with_coordinates: withCoordinates,
    },
  }
}

export function buildInsightsSection(sections, dataset, parsedQuery) {
  const { period } = parsedQuery
  const retrievedAt = dataset.fetched_at
  const facts = []

  const eq = sections.earthquake
  const vol = sections.volcano
  const gm = sections.ground_movement
  const geo = sections.geography
  const tl = sections.timeline

  if (eq.total_records > 0) {
    facts.push({
      id: 'fact-eq-count',
      category: 'earthquake',
      headline: `${eq.total_records.toLocaleString('id-ID')} Catatan Gempa`,
      fact_text: `Tahukah kamu? Terdapat ${eq.total_records.toLocaleString('id-ID')} catatan kajian gempa bumi dalam dataset periode ${period.label}.`,
      metric_value: eq.total_records,
      metric_label: 'catatan kajian gempa',
      source: '/api/v2/earthquake-tsunami',
      retrieved_at: retrievedAt,
      completeness: eq.completeness,
      focus: eq.highest_magnitude.context?.latitude !== null && eq.highest_magnitude.context?.latitude !== undefined
        ? {
            latitude: eq.highest_magnitude.context.latitude,
            longitude: eq.highest_magnitude.context.longitude,
            label: eq.highest_magnitude.context.location ?? 'Episenter gempa',
          }
        : null,
    })
  }

  if (!vol.current_official_status.highest_elevation.insufficient) {
    const hv = vol.current_official_status.highest_elevation.context
    facts.push({
      id: 'fact-highest-volcano',
      category: 'volcano',
      headline: `${hv.elevation_m.toLocaleString('id-ID')} mdpl`,
      fact_text: `Gunung ${hv.name}${hv.province ? ` (${hv.province})` : ''} merupakan gunung api aktif dengan elevasi tertinggi dalam daftar MAGMA yang tersedia, yaitu ${hv.elevation_m.toLocaleString('id-ID')} meter.`,
      metric_value: hv.elevation_m,
      metric_label: `elevasi G. ${hv.name}`,
      source: '/api/v2/volcano/list',
      retrieved_at: retrievedAt,
      completeness: vol.current_official_status.highest_elevation.completeness,
      focus: hv.latitude !== null && hv.longitude !== null
        ? { latitude: hv.latitude, longitude: hv.longitude, label: `G. ${hv.name}` }
        : null,
    })
  }

  if (!tl.insight.insufficient && tl.highest_month) {
    facts.push({
      id: 'fact-peak-month',
      category: 'timeline',
      headline: tl.highest_month.label,
      fact_text: `Bulan ${tl.highest_month.label} mencatat jumlah laporan terbanyak (${tl.highest_month.total.toLocaleString('id-ID')} catatan) dalam dataset yang dipilih.`,
      metric_value: tl.highest_month.total,
      metric_label: 'catatan pada bulan puncak',
      source: 'MAGMA v2 (VEN, Gempa, Gerakan Tanah, VONA, Press Release)',
      retrieved_at: retrievedAt,
      completeness: tl.insight.completeness,
      focus: null,
    })
  }

  if (!vol.historical_records.top_eruption_volcano.insufficient) {
    const tv = vol.historical_records.top_eruption_volcano.context
    facts.push({
      id: 'fact-top-eruption',
      category: 'eruption',
      headline: `G. ${tv.name}`,
      fact_text: `Terdapat ${tv.count.toLocaleString('id-ID')} laporan erupsi (VEN) yang tercatat untuk Gunung ${tv.name} pada dataset periode ${period.label}.`,
      metric_value: tv.count,
      metric_label: `laporan VEN G. ${tv.name}`,
      source: '/api/v2/volcano/ven',
      retrieved_at: retrievedAt,
      completeness: vol.historical_records.top_eruption_volcano.completeness,
      focus: tv.latitude !== null && tv.longitude !== null
        ? { latitude: tv.latitude, longitude: tv.longitude, label: `G. ${tv.name}` }
        : null,
    })
  }

  if (eq.farthest_pair) {
    const p = eq.farthest_pair
    facts.push({
      id: 'fact-eq-distance',
      category: 'earthquake',
      headline: `~${p.distance_km.toLocaleString('id-ID')} km`,
      fact_text: `Dua catatan gempa terjauh dalam dataset (${p.first.location ?? 'Lokasi A'} dan ${p.second.location ?? 'Lokasi B'}) memiliki jarak geografis sekitar ${p.distance_km.toLocaleString('id-ID')} km.`,
      metric_value: p.distance_km,
      metric_label: 'jarak garis lurus antar episenter',
      source: '/api/v2/earthquake-tsunami',
      retrieved_at: retrievedAt,
      completeness: eq.completeness,
      focus: {
        latitude: p.first.latitude,
        longitude: p.first.longitude,
        label: p.first.location ?? 'Episenter 1',
        secondary: {
          latitude: p.second.latitude,
          longitude: p.second.longitude,
          label: p.second.location ?? 'Episenter 2',
        },
      },
    })
  }

  if (!eq.highest_magnitude.insufficient && eq.highest_magnitude.context) {
    const hm = eq.highest_magnitude.context
    facts.push({
      id: 'fact-eq-max-mag',
      category: 'earthquake',
      headline: `M ${hm.magnitude}`,
      fact_text: `Magnitudo gempa terbesar dalam dataset tercatat sebesar M ${hm.magnitude} di ${hm.location ?? 'lokasi tercatat'} (${hm.event_time_wib?.slice(0, 10) ?? '-'}).`,
      metric_value: hm.magnitude,
      metric_label: 'magnitudo tertinggi tercatat',
      source: '/api/v2/earthquake-tsunami',
      retrieved_at: retrievedAt,
      completeness: eq.completeness,
      focus: hm.latitude !== null && hm.longitude !== null
        ? { latitude: hm.latitude, longitude: hm.longitude, label: hm.location ?? 'Episenter' }
        : null,
    })
  }

  if (!gm.top_region_insight.insufficient && gm.top_provinces[0]) {
    const topGm = gm.top_provinces[0]
    facts.push({
      id: 'fact-gm-province',
      category: 'ground_movement',
      headline: topGm.region,
      fact_text: `Provinsi ${topGm.region} muncul paling sering pada laporan tanggapan gerakan tanah dalam dataset ini (${topGm.count} catatan).`,
      metric_value: topGm.count,
      metric_label: 'laporan gerakan tanah',
      source: '/api/v2/ground-movement',
      retrieved_at: retrievedAt,
      completeness: gm.completeness,
      focus: topGm.latitude !== null && topGm.longitude !== null
        ? { latitude: topGm.latitude, longitude: topGm.longitude, label: topGm.region }
        : null,
    })
  }

  if (!geo.insight.insufficient && geo.top_regions[0]) {
    const tr = geo.top_regions[0]
    facts.push({
      id: 'fact-geo-top-region',
      category: 'geography',
      headline: `${tr.percentage}%`,
      fact_text: `Wilayah ${tr.region} menyumbang ${tr.percentage}% (${tr.count} catatan) dari seluruh catatan lintas domain yang memiliki atribut provinsi resmi.`,
      metric_value: tr.count,
      metric_label: `catatan di ${tr.region}`,
      source: 'MAGMA v2 (Volcano List, VEN, VONA, Gerakan Tanah)',
      retrieved_at: retrievedAt,
      completeness: geo.insight.completeness,
      focus: tr.center ? { ...tr.center, label: tr.region } : null,
    })
  }

  return {
    insufficient: facts.length === 0,
    message: facts.length === 0 ? INSUFFICIENT_MESSAGE : null,
    facts,
  }
}

export function buildRecapSection(sections, dataset, parsedQuery) {
  const { period } = parsedQuery
  const totalRecords = sections.overview.total_records_retrieved
  const dominantCategory = sections.top_category.ranking[0] ?? null
  const topRegion = sections.geography.top_regions[0] ?? null
  const peakMonth = sections.timeline.highest_month ?? null

  let notableStat = null
  if (!sections.earthquake.highest_magnitude.insufficient) {
    notableStat = {
      label: 'Magnitudo Tertinggi Tercatat',
      value: sections.earthquake.highest_magnitude.formatted_value,
      detail: sections.earthquake.highest_magnitude.context?.location ?? null,
    }
  } else if (!sections.volcano.historical_records.top_eruption_volcano.insufficient) {
    notableStat = {
      label: 'Gunung Api dengan VEN Terbanyak',
      value: sections.volcano.historical_records.top_eruption_volcano.formatted_value,
      detail: null,
    }
  }

  return {
    period,
    total_records_analyzed: totalRecords,
    dominant_category: dominantCategory && dominantCategory.count > 0 ? dominantCategory : null,
    most_represented_region: topRegion,
    most_active_month: peakMonth,
    notable_stat: notableStat,
    compact_map_points: sections.geography.map_points.slice(0, 80),
    dataset_coverage: Object.entries(dataset.sources).map(([key, meta]) => ({
      key,
      source: meta.source,
      status: meta.status,
      retrieved_records: meta.retrieved_records ?? null,
      total_available_api: meta.total_available_api ?? null,
      pages_fetched: meta.pages_fetched ?? null,
      total_pages: meta.total_pages ?? null,
      is_complete: meta.is_complete ?? null,
      fetched_at: meta.fetched_at,
    })),
  }
}

export async function generateWrappedBundle(query = {}) {
  const parsed = parseWrappedQuery(query)
  const dataset = await collectWrappedDataset({
    startDate: parsed.startDate,
    endDate: parsed.endDate,
    volcanoCode: parsed.volcanoCode,
    periodDays: parsed.periodDays,
    force: parsed.force,
  })
  const filtered = filterDataset(dataset, parsed)
  const { overview, top_category } = buildOverviewSection(dataset, filtered, parsed)
  const geography = buildGeographySection(dataset, filtered, parsed)
  const timeline = buildTimelineSection(dataset, filtered, parsed)
  const earthquake = buildEarthquakeSection(dataset, filtered, parsed)
  const volcano = buildVolcanoSection(dataset, filtered, parsed)
  const ground_movement = buildGroundMovementSection(dataset, filtered, parsed)

  const partialSections = {
    overview,
    top_category,
    geography,
    timeline,
    earthquake,
    volcano,
    ground_movement,
  }
  const insights = buildInsightsSection(partialSections, dataset, parsed)
  const recap = buildRecapSection(partialSections, dataset, parsed)

  return {
    meta: {
      source: 'MAGMA Indonesia Open API v2 (PVMBG)',
      mode: dataset.mode,
      cache: dataset.cache ?? 'miss',
      retrieved_at: dataset.fetched_at,
      period: parsed.period,
      available_years: filtered.availableYears,
      volcano_options: dataset.volcanoes.map((v) => ({ code: v.code, name: v.name, province: v.province })),
      source_status: dataset.sources,
    },
    overview,
    top_category,
    geography,
    timeline,
    earthquake,
    volcano,
    ground_movement,
    insights,
    recap,
  }
}

export const wrappedInternals = {
  haversineKm,
  filterDataset,
  INSUFFICIENT_MESSAGE,
}
