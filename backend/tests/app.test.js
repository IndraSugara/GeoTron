import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import { createApp } from '../src/app.js'
import { settings } from '../src/config/settings.js'

let server
let baseUrl

before(async () => {
  server = createApp().listen(0, '127.0.0.1')
  await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(() => server.close())

test('health endpoint reports the backend as available', async () => {
  const response = await fetch(`${baseUrl}/api/health`)

  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.status, 'ok')
  assert.equal(body.service, 'geotron-backend')
  assert.equal(Number.isNaN(Date.parse(body.timestamp)), false)
})

test('mock mode exposes empty events and marker lists without inventing records', async () => {
  settings.magmaMode = 'mock'
  const [eventsResponse, locationsResponse, metaResponse] = await Promise.all([
    fetch(`${baseUrl}/api/events`),
    fetch(`${baseUrl}/api/events/locations`),
    fetch(`${baseUrl}/api/meta`),
  ])

  assert.equal(eventsResponse.status, 200)
  assert.deepEqual((await eventsResponse.json()).data, [])
  assert.deepEqual((await locationsResponse.json()).data, [])
  assert.equal((await metaResponse.json()).mode, 'mock')
})

test('live mode validates and combines source records, then serves cached Cesium markers', async () => {
  const previous = {
    mode: settings.magmaMode,
    baseUrl: settings.magmaBaseUrl,
    accessToken: settings.magmaAccessToken,
  }
  let upstreamRequests = 0
  const fixtures = {
    '/api/v2/volcano/ven': { data: [{ id: 'ven-fixture', nama_gunung_api: 'Merapi', latitude: -7.5, longitude: 110.4, iso_datetime: '2026-12-10T10:00:00+07:00', tingkat_aktivitas: 'Level III (Siaga)' }], meta: { current_page: 1, last_page: 1 } },
    '/api/v2/ground-movement': { data: [{ id: 'ground-fixture', judul: 'Laporan lokasi', latitude: -7.6, longitude: 110.5, local_datetime: '2026-12-10 10:00:00' }], meta: { current_page: 1, last_page: 1 } },
    '/api/v2/earthquake-tsunami': { data: [{ id: 'quake-fixture', judul: 'Kajian gempa', latitude: -7.7, longitude: 110.6, local_datetime: '2026-12-10 11:00:00' }], meta: { current_page: 1, last_page: 1 } },
  }
  const upstream = createServer((request, response) => {
    upstreamRequests += 1
    assert.equal(request.headers.authorization, 'Bearer fixture-token')
    const payload = fixtures[new URL(request.url, 'http://localhost').pathname]
    response.writeHead(payload ? 200 : 404, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify(payload ?? { message: 'not found' }))
  })
  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')
  settings.magmaMode = 'live'
  settings.magmaBaseUrl = `http://127.0.0.1:${upstream.address().port}`
  settings.magmaAccessToken = 'fixture-token'

  try {
    const eventsResponse = await fetch(`${baseUrl}/api/events`)
    const events = await eventsResponse.json()
    assert.equal(eventsResponse.status, 200)
    assert.equal(events.data.length, 3)
    assert.deepEqual(new Set(events.data.map((event) => event.event_type)), new Set(['eruption', 'ground_movement', 'earthquake']))
    assert.equal(events.data.find((event) => event.event_type === 'eruption').official_status, 'Level III (Siaga)')

    const locationsResponse = await fetch(`${baseUrl}/api/events/locations`)
    const locations = await locationsResponse.json()
    assert.equal(locationsResponse.status, 200)
    assert.equal(locations.data.length, 3)
    assert.equal(upstreamRequests, 3)
  } finally {
    settings.magmaMode = previous.mode
    settings.magmaBaseUrl = previous.baseUrl
    settings.magmaAccessToken = previous.accessToken
    upstream.close()
    await once(upstream, 'close')
  }
})

test('events route validates event type and pagination inputs', async () => {
  const [typeResponse, pageResponse] = await Promise.all([
    fetch(`${baseUrl}/api/events?event_type=prediction`),
    fetch(`${baseUrl}/api/events?page=0`),
  ])

  assert.equal(typeResponse.status, 400)
  assert.equal((await typeResponse.json()).error.code, 'INVALID_QUERY')
  assert.equal(pageResponse.status, 400)
  assert.equal((await pageResponse.json()).error.code, 'INVALID_QUERY')
})

test('admin sync is disabled without an admin token', async () => {
  const response = await fetch(`${baseUrl}/api/admin/sync`, { method: 'POST' })

  assert.equal(response.status, 403)
  assert.equal((await response.json()).error.code, 'FORBIDDEN')
})

test('spatial my-location validates coordinates and proxies public MAGMA geospatial context', async () => {
  const [missingRes, outOfRangeRes] = await Promise.all([
    fetch(`${baseUrl}/api/spatial/my-location`),
    fetch(`${baseUrl}/api/spatial/my-location?lat=20&lng=110`),
  ])
  assert.equal(missingRes.status, 400)
  assert.equal((await missingRes.json()).error.code, 'INVALID_QUERY')
  assert.equal(outOfRangeRes.status, 422)
  assert.equal((await outOfRangeRes.json()).error.code, 'COORDINATES_OUT_OF_RANGE')

  const previous = {
    mode: settings.magmaMode,
    baseUrl: settings.magmaBaseUrl,
  }
  const upstream = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost')
    if (url.pathname === '/api/public/geohazard/my-location') {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      return response.end(JSON.stringify({
        success: true,
        data: { provinsi: 'MALUKU UTARA', kab_kota: 'HALMAHERA BARAT', volcano: null },
      }))
    }
    response.writeHead(404, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ message: 'not found' }))
  })
  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')
  settings.magmaMode = 'live'
  settings.magmaBaseUrl = `http://127.0.0.1:${upstream.address().port}`

  try {
    const res = await fetch(`${baseUrl}/api/spatial/my-location?lat=1.488&lng=127.63`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.success, true)
    assert.equal(body.data.provinsi, 'MALUKU UTARA')
    assert.equal(body.meta.source, 'MAGMA Geospatial API')
  } finally {
    settings.magmaMode = previous.mode
    settings.magmaBaseUrl = previous.baseUrl
    upstream.close()
    await once(upstream, 'close')
  }
})

after(() => {
  settings.magmaMode = process.env.MAGMA_MODE ?? 'live'
})