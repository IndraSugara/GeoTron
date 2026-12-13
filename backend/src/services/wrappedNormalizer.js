const TZ_OFFSETS = {
  WIB: '+07:00',
  'ASIA/JAKARTA': '+07:00',
  WITA: '+08:00',
  'ASIA/MAKASSAR': '+08:00',
  WIT: '+09:00',
  'ASIA/JAYAPURA': '+09:00',
  UTC: 'Z',
  GMT: 'Z',
  Z: 'Z',
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

function resolveTzOffset(tzHint) {
  if (!tzHint || typeof tzHint !== 'string') return '+07:00'
  const key = tzHint.trim().toUpperCase()
  if (TZ_OFFSETS[key]) return TZ_OFFSETS[key]
  if (/^[+-]\d{2}:\d{2}$/.test(key)) return key
  return '+07:00'
}

export function parseTimestamp(rawValue, tzHint = null) {
  if (!rawValue || typeof rawValue !== 'string') return null
  const trimmed = rawValue.trim()
  if (!trimmed) return null

  let isoCandidate = trimmed
  let detectedTz = tzHint ? String(tzHint).trim() : null

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const offset = resolveTzOffset(tzHint)
    isoCandidate = `${trimmed}T00:00:00${offset}`
  } else if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const normalizedTime = trimmed.replace(' ', 'T')
    const withSeconds = normalizedTime.length === 16 ? `${normalizedTime}:00` : normalizedTime
    const offset = resolveTzOffset(tzHint)
    isoCandidate = `${withSeconds}${offset}`
  } else if (trimmed.includes(' ') && !trimmed.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    isoCandidate = trimmed.replace(' ', 'T')
  }

  const ms = Date.parse(isoCandidate)
  if (!Number.isFinite(ms)) return null

  if (!detectedTz) {
    if (trimmed.endsWith('Z')) detectedTz = 'UTC'
    else {
      const match = trimmed.match(/([+-]\d{2}:?\d{2})$/)
      if (match) detectedTz = match[1]
    }
  }

  const wibDateObj = new Date(ms + WIB_OFFSET_MS)
  const wibIso = `${wibDateObj.toISOString().slice(0, 19)}+07:00`

  return {
    ms,
    utc_iso: new Date(ms).toISOString(),
    wib_iso: wibIso,
    wib_date: wibIso.slice(0, 10),
    year: Number(wibIso.slice(0, 4)),
    month: wibIso.slice(0, 7),
    month_num: Number(wibIso.slice(5, 7)),
    original_timestamp: trimmed,
    original_timezone: detectedTz ?? 'WIB (assumed)',
  }
}

export function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function validCoordinates(latitude, longitude) {
  const lat = toFiniteNumber(latitude)
  const lng = toFiniteNumber(longitude)
  if (lat === null || lng === null) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { latitude: lat, longitude: lng }
}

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

const UPPER_ACRONYMS = new Set(['DKI', 'DI', 'NAD', 'NTB', 'NTT'])

export function normalizeRegionLabel(raw) {
  if (!raw || typeof raw !== 'string') return null
  const cleaned = raw.replace(/\s+/g, ' ').trim()
  if (!cleaned) return null
  return cleaned
    .split(' ')
    .map((word) => {
      const upper = word.toUpperCase()
      if (UPPER_ACRONYMS.has(upper)) return upper
      return upper.charAt(0) + upper.slice(1).toLowerCase()
    })
    .join(' ')
}

export function dedupeRecords(records, keyFn) {
  const seen = new Set()
  const out = []
  for (const record of records) {
    const key = keyFn(record)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(record)
  }
  return out
}

export function normalizeVolcanoList(rawList) {
  if (!Array.isArray(rawList)) return []
  return dedupeRecords(
    rawList
      .map((item) => {
        if (!item || typeof item !== 'object') return null
        const code = item.ga_code ? String(item.ga_code).trim() : null
        const name = item.ga_nama_gapi ? String(item.ga_nama_gapi).trim() : null
        if (!code || !name) return null
        const coords = validCoordinates(item.ga_lat_gapi, item.ga_lon_gapi)
        const sinceDate = item.since?.date ? parseTimestamp(item.since.date, item.since.timezone ?? null) : null
        return {
          code,
          smithsonian_id: toFiniteNumber(item.smithsonian_id),
          name,
          regency: item.ga_kab_gapi ? String(item.ga_kab_gapi).trim() : null,
          province: normalizeRegionLabel(item.ga_prov_gapi),
          nearest_city: item.ga_koter_gapi ? String(item.ga_koter_gapi).trim() : null,
          elevation_m: toFiniteNumber(item.ga_elev_gapi),
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
          status_code: toFiniteNumber(item.ga_status),
          has_vona: Boolean(item.has_vona),
          since_date: sinceDate?.wib_date ?? (item.since?.date ?? null),
          since_timezone: item.since?.timezone ?? null,
        }
      })
      .filter(Boolean),
    (v) => v.code,
  )
}

export function normalizeVolcanoStatus(rawPayload) {
  const latest = Array.isArray(rawPayload?.latest) ? rawPayload.latest : []
  return latest
    .map((group) => ({
      level: toFiniteNumber(group.level),
      status: group.status ? String(group.status).trim() : null,
      count: toFiniteNumber(group.jumlah) ?? (Array.isArray(group.daftar_gunungapi) ? group.daftar_gunungapi.length : 0),
      volcanoes: Array.isArray(group.daftar_gunungapi) ? group.daftar_gunungapi.map((v) => String(v).trim()).filter(Boolean) : [],
    }))
    .filter((group) => group.status !== null)
}

export function normalizeVarList(rawList) {
  if (!Array.isArray(rawList)) return []
  return dedupeRecords(
    rawList
      .map((item) => {
        const volcano = item?.gunung_api
        const report = item?.laporan_terakhir
        if (!volcano?.code) return null
        const coords = validCoordinates(volcano.koordinat?.latitude, volcano.koordinat?.longitude)
        const reportDate = parseTimestamp(report?.tanggal, 'WIB')
        return {
          volcano_code: String(volcano.code).trim(),
          volcano_name: volcano.nama ? String(volcano.nama).trim() : null,
          status_code: toFiniteNumber(volcano.status),
          elevation_m: toFiniteNumber(volcano.elevation),
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
          noticenumber: report?.noticenumber ? String(report.noticenumber).trim() : null,
          report_date: reportDate?.wib_date ?? (report?.tanggal ?? null),
          author: report?.dibuat_oleh ? String(report.dibuat_oleh).trim() : null,
          visual_summary: stripHtml(report?.visual?.deskripsi),
          photo_url: report?.visual?.foto ?? null,
          share_url: item.share?.url ?? item.url ?? null,
        }
      })
      .filter(Boolean),
    (r) => `${r.volcano_code}:${r.noticenumber ?? 'latest'}`,
  )
}

export function normalizeEruptionRecords(rawItems, volcanoProvinceMap = new Map()) {
  if (!Array.isArray(rawItems)) return []
  return dedupeRecords(
    rawItems
      .map((item) => {
        if (!item?.id) return null
        const coords = validCoordinates(item.latitude, item.longitude)
        const eventTs = parseTimestamp(item.iso_datetime, 'UTC')
          ?? parseTimestamp(item.local_datetime, item.time_zone ?? 'WIB')
          ?? parseTimestamp(item.local_date, item.time_zone ?? 'WIB')
        const code = item.code_ga ? String(item.code_ga).trim() : null
        const province = code ? volcanoProvinceMap.get(code) ?? null : null
        return {
          id: String(item.id),
          category: 'eruption',
          volcano_code: code,
          volcano_name: item.nama_gunung_api ? String(item.nama_gunung_api).trim() : null,
          province,
          elevation_m: toFiniteNumber(item.elevation),
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
          official_status: item.tingkat_aktivitas ? String(item.tingkat_aktivitas).trim() : null,
          description: [stripHtml(item.deskripsi?.visual), stripHtml(item.deskripsi?.instrumental)].filter(Boolean).join(' ') || null,
          event_time: eventTs,
          share_url: item.share?.url ?? null,
        }
      })
      .filter(Boolean),
    (r) => r.id,
  )
}

export function normalizeVonaRecords(rawItems, volcanoProvinceMap = new Map()) {
  if (!Array.isArray(rawItems)) return []
  return dedupeRecords(
    rawItems
      .map((item) => {
        const id = item?.uuid ?? item?.noticenumber
        if (!id) return null
        const info = item.volcano_information ?? {}
        const coords = validCoordinates(info.latitude, info.longitude)
        const eventTs = parseTimestamp(item.issued_utc, 'UTC') ?? parseTimestamp(item.issued, 'WIB')
        const code = (item.code_id ?? info.code) ? String(item.code_id ?? info.code).trim() : null
        const province = code ? volcanoProvinceMap.get(code) ?? null : null
        return {
          id: String(id),
          category: 'vona',
          noticenumber: item.noticenumber ? String(item.noticenumber).trim() : null,
          volcano_code: code,
          volcano_name: (item.volcano ?? info.name) ? String(item.volcano ?? info.name).trim() : null,
          province,
          elevation_m: toFiniteNumber(info.elevation),
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
          cu_code: item.cu_code ? String(item.cu_code).trim().toUpperCase() : null,
          prev_code: item.prev_code ? String(item.prev_code).trim().toUpperCase() : null,
          vch_asl: toFiniteNumber(item.vch_asl),
          vch_summit: toFiniteNumber(item.vch_summit),
          notice_type: item.type ? String(item.type).trim().toUpperCase() : null,
          description: stripHtml(item.description ?? item.vas),
          event_time: eventTs,
          share_url: item.share?.url ?? null,
        }
      })
      .filter(Boolean),
    (r) => r.id,
  )
}

export function normalizeEarthquakeRecords(rawItems) {
  if (!Array.isArray(rawItems)) return []
  return dedupeRecords(
    rawItems
      .map((item) => {
        if (!item?.id) return null
        const coords = validCoordinates(item.latitude, item.longitude)
        const tz = item.time_zone ?? item.zone ?? 'WIB'
        const eventTs = parseTimestamp(item.local_datetime ?? item.date, tz)
        const mmi = typeof item.intensitas === 'string' && item.intensitas.trim() ? item.intensitas.trim() : null
        const tsunamiPotential = typeof item.berpotensi_tsunami === 'boolean' ? item.berpotensi_tsunami : null
        return {
          id: String(item.id),
          category: 'earthquake',
          title: item.judul ? String(item.judul).trim() : null,
          magnitude: toFiniteNumber(item.magnitude),
          depth_km: toFiniteNumber(item.kedalaman),
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
          location: item.lokasi ? String(item.lokasi).trim() : null,
          nearest_city: item.kota_terdekat ? String(item.kota_terdekat).trim() : null,
          intensity_mmi: mmi,
          tsunami_potential: tsunamiPotential,
          event_time: eventTs,
          share_url: item.share?.url ?? item.url ?? null,
        }
      })
      .filter(Boolean),
    (r) => r.id,
  )
}

export function normalizeGroundMovementRecords(rawItems) {
  if (!Array.isArray(rawItems)) return []
  return dedupeRecords(
    rawItems
      .map((item) => {
        const record = item?.laporan ? item.laporan : item
        if (!record?.id) return null
        const coords = validCoordinates(record.latitude, record.longitude)
        const tz = record.time_zone ?? 'WIB'
        const eventTs = parseTimestamp(record.iso_datetime, tz) ?? parseTimestamp(record.local_datetime, tz)
        const updatedTs = parseTimestamp(record.updated_at, tz)
        return {
          id: String(record.id),
          category: 'ground_movement',
          title: record.judul ? String(record.judul).trim() : null,
          reporter: record.pelapor ? String(record.pelapor).trim() : null,
          province: normalizeRegionLabel(record.provinsi),
          regency: normalizeRegionLabel(record.kabupaten_kota),
          district: normalizeRegionLabel(record.kecamatan),
          village: normalizeRegionLabel(record.kelurahan),
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
          description: stripHtml(record.deskripsi),
          vulnerability: stripHtml(record.kerentanan),
          recommendation: stripHtml(record.rekomendasi ?? item?.rekomendasi),
          event_time: eventTs,
          updated_time: updatedTs,
          share_url: item?.share?.url ?? record.url ?? null,
        }
      })
      .filter(Boolean),
    (r) => r.id,
  )
}

export function normalizePressReleaseRecords(rawItems, volcanoProvinceMap = new Map()) {
  if (!Array.isArray(rawItems)) return []
  return dedupeRecords(
    rawItems
      .map((item) => {
        const id = item?.id ?? item?.route
        if (!id) return null
        const publishedTs = parseTimestamp(item.date, 'UTC')
        const volcanoCode = item.volcano?.code ? String(item.volcano.code).trim() : null
        return {
          id: String(id),
          category: 'press_release',
          title: item.title ? String(item.title).trim() : null,
          route: item.route ? String(item.route).trim() : null,
          letter_number: item.letter_number ? String(item.letter_number).trim() : null,
          author: item.author ? String(item.author).trim() : null,
          volcano_code: volcanoCode,
          volcano_name: item.volcano?.name ? String(item.volcano.name).trim() : null,
          province: volcanoCode ? volcanoProvinceMap.get(volcanoCode) ?? null : null,
          published_time: publishedTs,
          detail_url: item.detail_url ?? null,
        }
      })
      .filter(Boolean),
    (r) => r.id,
  )
}
