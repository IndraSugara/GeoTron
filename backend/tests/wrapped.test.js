import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import { createApp } from '../src/app.js'
import { settings } from '../src/config/settings.js'
import {
  dedupeRecords,
  normalizeEarthquakeRecords,
  normalizeGroundMovementRecords,
  parseTimestamp,
} from '../src/services/wrappedNormalizer.js'
import { wrappedInternals } from '../src/services/wrappedEngine.js'

let server
let baseUrl

before(async () => {
  server = createApp().listen(0, '127.0.0.1')
  await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(() => server.close())

test('normalizer preserves original timezone, converts to WIB, and avoids null-to-zero coercion', () => {
  const tsWita = parseTimestamp('2026-11-10 14:00:00', 'WITA')
  assert.equal(tsWita.wib_iso, '2026-11-10T13:00:00+07:00')
  assert.equal(tsWita.original_timezone, 'WITA')
  assert.equal(tsWita.original_timestamp, '2026-11-10 14:00:00')

  const quakes = normalizeEarthquakeRecords([
    {
      id: 'q1',
      judul: 'Gempa 1',
      magnitude: '',
      kedalaman: null,
      latitude: null,
      longitude: null,
      local_datetime: '2026-11-10 14:00:00',
      time_zone: 'WIT',
      intensitas: '   ',
    },
    {
      id: 'q1',
      judul: 'Gempa 1 duplikat',
      magnitude: 5.5,
    },
  ])
  assert.equal(quakes.length, 1)
  assert.equal(quakes[0].magnitude, null)
  assert.equal(quakes[0].depth_km, null)
  assert.equal(quakes[0].latitude, null)
  assert.equal(quakes[0].intensity_mmi, null)
  assert.equal(quakes[0].event_time.wib_iso, '2026-11-10T12:00:00+07:00')

  const gm = normalizeGroundMovementRecords([
    {
      laporan: {
        id: 'gm1',
        judul: 'Gerakan Tanah',
        provinsi: 'JAWA BARAT',
        kabupaten_kota: 'KABUPATEN GARUT',
        latitude: 95,
        longitude: 107.8,
        local_datetime: '2026-11-05 09:00:00',
        updated_at: '2026-11-05 11:00:00',
        time_zone: 'WIB',
      },
    },
  ])
  assert.equal(gm[0].province, 'Jawa Barat')
  assert.equal(gm[0].latitude, null)
  assert.equal(gm[0].event_time.wib_date, '2026-11-05')
  assert.equal(gm[0].updated_time.wib_iso, '2026-11-05T11:00:00+07:00')

  const unique = dedupeRecords([{ id: 'a' }, { id: 'a' }, { id: 'b' }], (x) => x.id)
  assert.equal(unique.length, 2)
})

test('wrapped returns insufficient state cleanly in mock mode across all routes', async () => {
  const prevMode = settings.magmaMode
  settings.magmaMode = 'mock'
  try {
    const routes = [
      '/api/wrapped/overview',
      '/api/wrapped/earthquake',
      '/api/wrapped/volcano',
      '/api/wrapped/ground-movement',
      '/api/wrapped/geography',
      '/api/wrapped/timeline',
      '/api/wrapped/insights',
      '/api/wrapped/summary',
    ]
    for (const route of routes) {
      const res = await fetch(`${baseUrl}${route}`)
      assert.equal(res.status, 200)
    }
    const summary = await (await fetch(`${baseUrl}/api/wrapped/summary`)).json()
    const geofactRes = await fetch(`${baseUrl}/api/geofact/summary`)
    assert.equal(geofactRes.status, 200)
    assert.equal(summary.overview.insight.insufficient, true)
    assert.equal(summary.overview.insight.message, wrappedInternals.INSUFFICIENT_MESSAGE)
    assert.equal(summary.earthquake.average_magnitude.insufficient, true)
  } finally {
    settings.magmaMode = prevMode
  }
})

test('wrapped validates query parameters', async () => {
  const [badCat, badYear, badRange] = await Promise.all([
    fetch(`${baseUrl}/api/wrapped/summary?category=tsunami_prediction`),
    fetch(`${baseUrl}/api/wrapped/summary?year=abcd`),
    fetch(`${baseUrl}/api/wrapped/summary?start_date=2026-12-10&end_date=2026-12-01`),
  ])
  assert.equal(badCat.status, 400)
  assert.equal(badYear.status, 400)
  assert.equal(badRange.status, 400)
})

test('wrapped paginates, handles 429 retry-after, isolates partial endpoint failures, caches snapshots, and computes accurate stats', async () => {
  const previous = {
    mode: settings.magmaMode,
    baseUrl: settings.magmaBaseUrl,
    accessToken: settings.magmaAccessToken,
  }

  let totalUpstreamCalls = 0
  let visualRetryOnce = false

  const upstream = createServer((req, res) => {
    totalUpstreamCalls += 1
    const url = new URL(req.url, 'http://localhost')
    const page = Number(url.searchParams.get('page') ?? '1')

    const send = (status, body, headers = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
      res.end(JSON.stringify(body))
    }

    if (url.pathname === '/api/v2/volcano/list') {
      return send(200, [
        { ga_code: 'SMR', ga_nama_gapi: 'Semeru', ga_prov_gapi: 'Jawa Timur', ga_elev_gapi: 3676, ga_lat_gapi: -8.108, ga_lon_gapi: 112.92, ga_status: 3 },
        { ga_code: 'KRA', ga_nama_gapi: 'Anak Krakatau', ga_prov_gapi: 'Lampung', ga_elev_gapi: 157, ga_lat_gapi: -6.102, ga_lon_gapi: 105.423, ga_status: 2 },
      ])
    }
    if (url.pathname === '/api/v2/geohazard-dashboard/gunung-api') {
      return send(200, {
        latest: [
          { level: 2, status: 'Level II (Waspada)', jumlah: 1, daftar_gunungapi: ['Anak Krakatau'] },
          { level: 3, status: 'Level III (Siaga)', jumlah: 1, daftar_gunungapi: ['Semeru'] },
        ],
      })
    }
    if (url.pathname === '/api/v2/volcano/var') {
      return send(200, [
        { gunung_api: { code: 'SMR', nama: 'Semeru', status: 3, elevation: 3676, koordinat: { latitude: -8.108, longitude: 112.92 } }, laporan_terakhir: { noticenumber: '202612050001', tanggal: '2026-12-05' } },
      ])
    }
    if (url.pathname === '/api/v2/volcano/visual') {
      if (!visualRetryOnce) {
        visualRetryOnce = true
        return send(429, { message: 'Too Many Requests' }, { 'Retry-After': '0' })
      }
      return send(200, { success: true, data: { total: 4, data: [{ id: 'SMR:CAM:0', volcano_code: 'SMR', volcano_name: 'Semeru', station: 'CAM', sensor: 'CCTV' }] } })
    }
    if (url.pathname === '/api/v2/geohazard-dashboard/statistics') {
      return send(200, { var: 42, ven: 10, vona: 4 })
    }
    if (url.pathname === '/api/v2/geohazard-dashboard/rektek') {
      // Simulasikan 1 endpoint gagal agar partial resilience teruji
      return send(503, { message: 'Service Unavailable' })
    }
    if (url.pathname === '/api/v2/volcano/ven') {
      if (page === 1) {
        return send(200, {
          data: [
            { id: 'ven-1', code_ga: 'SMR', nama_gunung_api: 'Semeru', latitude: -8.108, longitude: 112.92, elevation: 3676, iso_datetime: '2026-11-15T06:00:00Z', tingkat_aktivitas: 'Level III (Siaga)' },
            { id: 'ven-2', code_ga: 'SMR', nama_gunung_api: 'Semeru', latitude: -8.108, longitude: 112.92, elevation: 3676, iso_datetime: '2026-11-10T06:00:00Z', tingkat_aktivitas: 'Level III (Siaga)' },
          ],
          meta: { current_page: 1, last_page: 2, total: 3, per_page: 2 },
        })
      }
      return send(200, {
        data: [
          { id: 'ven-3', code_ga: 'KRA', nama_gunung_api: 'Anak Krakatau', latitude: -6.102, longitude: 105.423, elevation: 157, iso_datetime: '2026-10-05T06:00:00Z', tingkat_aktivitas: 'Level II (Waspada)' },
        ],
        meta: { current_page: 2, last_page: 2, total: 3, per_page: 2 },
      })
    }
    if (url.pathname === '/api/v2/volcano/vona') {
      return send(200, {
        data: [
          { uuid: 'vona-1', noticenumber: '2026SMR1', code_id: 'SMR', volcano: 'Semeru', cu_code: 'ORANGE', issued_utc: '2026-11-15T06:05:00Z', volcano_information: { latitude: -8.108, longitude: 112.92, elevation: 3676 } },
        ],
        meta: { current_page: 1, last_page: 1, total: 1, per_page: 15 },
      })
    }
    if (url.pathname === '/api/v2/earthquake-tsunami/filter' || url.pathname === '/api/v2/earthquake-tsunami') {
      return send(200, {
        data: [
          { id: 'eq-1', judul: 'Gempa Tanimbar', magnitude: 6.4, kedalaman: 120, latitude: -7.08, longitude: 130.07, lokasi: 'TANIMBAR', local_datetime: '2026-11-12 08:00:00', time_zone: 'WIB', intensitas: 'III MMI', berpotensi_tsunami: false },
          { id: 'eq-2', judul: 'Gempa Aceh', magnitude: 5.1, kedalaman: 10, latitude: 3.79, longitude: 95.72, lokasi: 'ACEH', local_datetime: '2026-10-20 10:00:00', time_zone: 'WIB', intensitas: 'II MMI', berpotensi_tsunami: false },
          { id: 'eq-3', judul: 'Gempa Tanimbar 2', magnitude: 5.0, kedalaman: 45, latitude: -7.1, longitude: 130.1, lokasi: 'TANIMBAR', local_datetime: '2026-11-18 11:00:00', time_zone: 'WIB', intensitas: null, berpotensi_tsunami: true },
        ],
        meta: { current_page: 1, last_page: 1, total: 3, per_page: 15 },
      })
    }
    if (url.pathname === '/api/v2/ground-movement/filter' || url.pathname === '/api/v2/ground-movement') {
      return send(200, {
        data: [
          { id: 'gm-1', judul: 'Kajian Garut', provinsi: 'JAWA BARAT', kabupaten_kota: 'KABUPATEN GARUT', latitude: -7.46, longitude: 107.88, iso_datetime: '2026-11-03T07:35:00+07:00', kerentanan: 'Tinggi', rekomendasi: 'Relokasi' },
        ],
        meta: { current_page: 1, last_page: 1, total: 1, per_page: 15 },
      })
    }
    if (url.pathname === '/api/v2/press-release') {
      return send(200, {
        data: [
          { id: 'pr-1', title: 'Rilis Semeru', route: 'rilis-semeru', date: '2026-11-16T02:00:00Z', volcano: { code: 'SMR', name: 'Semeru' } },
        ],
        meta: { current_page: 1, last_page: 1, total: 1, per_page: 50 },
      })
    }
    return send(404, { message: 'not found' })
  })

  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')
  settings.magmaMode = 'live'
  settings.magmaBaseUrl = `http://127.0.0.1:${upstream.address().port}`
  settings.magmaAccessToken = 'fixture-token'

  try {
    const res1 = await fetch(`${baseUrl}/api/wrapped/summary?year=2026`)
    assert.equal(res1.status, 200)
    const body = await res1.json()

    // Total records retrieved across 5 categories: 3 ven + 3 eq + 1 gm + 1 vona + 1 pr = 9
    assert.equal(body.overview.total_records_retrieved, 9)
    assert.equal(body.overview.volcano_list_count, 2)
    assert.equal(body.overview.visual_cameras_total, 4)

    // Partial failure resilience: rektek failed, other sources worked
    assert.equal(body.meta.source_status.dashboard_rektek.status, 'unavailable')
    assert.equal(body.meta.source_status.eruption.is_complete, true)
    assert.equal(body.meta.source_status.eruption.pages_fetched, 2)

    // Earthquake stats
    assert.equal(body.earthquake.highest_magnitude.value, 6.4)
    assert.equal(body.earthquake.deepest_hypocenter.value, 120)
    assert.equal(body.earthquake.shallowest_hypocenter.value, 10)
    assert.equal(body.earthquake.average_magnitude.value, 5.5)
    assert.equal(body.earthquake.most_frequent_location.context.location, 'TANIMBAR')
    assert.equal(body.earthquake.tsunami_potential.value, 1)
    assert.ok(body.earthquake.farthest_pair.distance_km > 3500)

    // Volcano spotlight
    assert.equal(body.volcano.current_official_status.highest_elevation.value, 3676)
    assert.equal(body.volcano.current_official_status.lowest_elevation.value, 157)
    assert.equal(body.volcano.historical_records.top_eruption_volcano.context.code, 'SMR')
    assert.equal(body.volcano.historical_records.top_eruption_volcano.value, 2)

    // Geography spotlight (Jawa Timur has 2 VEN + 1 VONA + 1 PR = 4 records)
    assert.equal(body.geography.top_regions[0].region, 'Jawa Timur')
    assert.equal(body.geography.top_regions[0].count, 4)

    // Timeline
    assert.equal(body.timeline.highest_month.month, '2026-11')

    // Insights generated from real facts
    assert.ok(body.insights.facts.length >= 5)

    // Caching: subsequent call to /earthquake must NOT trigger upstream calls
    const callsBeforeSecond = totalUpstreamCalls
    const res2 = await fetch(`${baseUrl}/api/wrapped/earthquake?year=2026`)
    assert.equal(res2.status, 200)
    assert.equal(totalUpstreamCalls, callsBeforeSecond)

    // Category filter: earthquake-only keeps 3 earthquakes and excludes others
    const eqOnly = await (await fetch(`${baseUrl}/api/wrapped/summary?year=2026&category=earthquake`)).json()
    assert.equal(eqOnly.overview.total_records_retrieved, 3)
    assert.equal(eqOnly.top_category.insight.context.winner.key, 'earthquake')

    // Date range filter excluding all records -> insufficient message
    const emptyRange = await (await fetch(`${baseUrl}/api/wrapped/summary?start_date=2025-01-01&end_date=2025-01-31`)).json()
    assert.equal(emptyRange.overview.total_records_retrieved, 0)
    assert.equal(emptyRange.earthquake.average_magnitude.insufficient, true)
    assert.equal(emptyRange.earthquake.average_magnitude.message, wrappedInternals.INSUFFICIENT_MESSAGE)
  } finally {
    settings.magmaMode = previous.mode
    settings.magmaBaseUrl = previous.baseUrl
    settings.magmaAccessToken = previous.accessToken
    upstream.close()
    await once(upstream, 'close')
  }
})
