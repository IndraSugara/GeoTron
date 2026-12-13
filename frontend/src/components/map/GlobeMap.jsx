/**
 * GlobeMap — peta 3D interaktif GeoTron (tanpa dependensi eksternal).
 *
 * Renderer canvas 2D dengan tiga mode tampilan:
 * - '3d'      : globe ortografis dengan atmosfer, lapisan awan, dan graticule.
 * - '2d'      : proyeksi equirectangular datar (peta Indonesia penuh).
 * - 'terrain' : globe ortografis dengan relief daratan yang lebih tegas.
 *
 * Interaksi: drag untuk memutar, scroll untuk zoom, klik marker untuk memilih
 * kejadian. Garis pantai berasal dari Natural Earth 110m (public domain),
 * disimpan di src/assets/world-land.json.
 *
 * Props (kontrak stabil untuk halaman):
 * - events:          daftar kejadian berkoordinat.
 * - selectedEventId: id kejadian yang disorot.
 * - onSelectEvent:   callback(event) saat marker dipilih.
 * - focusEvent:      kejadian yang kameranya dituju (flyTo).
 * - mode:            '3d' | '2d' | 'terrain' (opsional, default '3d').
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import worldLand from '../../assets/world-land.json'

const DEG = Math.PI / 180
const HOME = { lon: 118, lat: -2.5 }

const MARKER_STYLE = {
  eruption: { color: '#fb7185', ring: 'rgba(251, 113, 133, 0.55)', shape: 'triangle' },
  earthquake: { color: '#f59e0b', ring: 'rgba(245, 158, 11, 0.5)', shape: 'circle' },
  ground_movement: { color: '#34d399', ring: 'rgba(52, 211, 153, 0.45)', shape: 'diamond' },
}

function markerStyle(domain) {
  return MARKER_STYLE[domain] ?? { color: '#94a3b8', ring: 'rgba(148, 163, 184, 0.4)', shape: 'circle' }
}

/* --------------------------- proyeksi --------------------------- */

function projectOrtho(lon, lat, view, w, h) {
  if (lon === null || lat === null) return null
  const phi = lat * DEG
  const phi0 = view.lat * DEG
  const lambda = (lon - view.lon) * DEG
  const cosc =
    Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(lambda)
  if (cosc <= 0.001) return null
  const r = view.radius
  const x = r * Math.cos(phi) * Math.sin(lambda)
  const y = r * (Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(lambda))
  return [w / 2 + x, h / 2 - y, cosc]
}

function projectFlat(lon, lat, view, w, h) {
  if (lon === null || lat === null) return null
  const base = Math.min(w / 360, h / 170)
  const scale = base * view.zoom
  return [w / 2 + (lon - view.lon) * scale, h / 2 - (lat - view.lat) * scale, 1]
}

function project(lon, lat, view, w, h, mode) {
  return mode === '2d' ? projectFlat(lon, lat, view, w, h) : projectOrtho(lon, lat, view, w, h)
}

/* --------------------------- util warna --------------------------- */

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '')
  const n = Number.parseInt(clean, 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/* --------------------------- data awan --------------------------- */

const CLOUDS = [
  { lon: 96, lat: 8, r: 46, a: 0.20, speed: 0.010 },
  { lon: 112, lat: 14, r: 58, a: 0.17, speed: 0.008 },
  { lon: 128, lat: 2, r: 40, a: 0.15, speed: 0.013 },
  { lon: 140, lat: -6, r: 52, a: 0.18, speed: 0.009 },
  { lon: 104, lat: -10, r: 36, a: 0.14, speed: 0.011 },
  { lon: 120, lat: -16, r: 44, a: 0.12, speed: 0.007 },
  { lon: 88, lat: -4, r: 34, a: 0.13, speed: 0.012 },
  { lon: 134, lat: 20, r: 48, a: 0.14, speed: 0.006 },
  { lon: 152, lat: 6, r: 30, a: 0.12, speed: 0.009 },
  { lon: 74, lat: 18, r: 42, a: 0.10, speed: 0.005 },
]

/* --------------------------- komponen --------------------------- */

export default function GlobeMap({
  events = [],
  selectedEventId = null,
  onSelectEvent,
  focusEvent = null,
  highlightArea = null,
  mode = '3d',
  className = '',
}) {
  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const viewRef = useRef({ lon: HOME.lon, lat: HOME.lat, zoom: 1, radius: 200 })
  const markersRef = useRef([])
  const hoverRef = useRef(null)
  const animRef = useRef(null)
  const dragRef = useRef({ active: false, moved: false, x: 0, y: 0 })
  const focusAnimRef = useRef(null)
  const [hovered, setHovered] = useState(null)
  const [ready, setReady] = useState(false)
  const [zoomLabel, setZoomLabel] = useState(100)

  const mappable = useMemo(
    () => events.filter((event) => event.latitude !== null && event.longitude !== null),
    [events],
  )

  const selectedEvent = useMemo(
    () =>
      (selectedEventId &&
        mappable.find((event) => String(event.id) === String(selectedEventId))) ||
      null,
    [mappable, selectedEventId],
  )

  /* --------------------------- gambar --------------------------- */

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    const view = viewRef.current
    const flat = mode === '2d'
    const radius = Math.min(w, h) * 0.46 * view.zoom
    view.radius = radius
    const time = performance.now() / 1000

    /* langit */
    const sky = ctx.createLinearGradient(0, 0, w, h)
    sky.addColorStop(0, '#030a12')
    sky.addColorStop(0.5, '#051019')
    sky.addColorStop(1, '#020810')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)

    if (!flat) {
      /* bintang halus */
      ctx.save()
      for (let i = 0; i < 90; i += 1) {
        const sx = (i * 137.508) % w
        const sy = (i * 71.3) % h
        const twinkle = 0.25 + 0.35 * Math.abs(Math.sin(time * 0.6 + i))
        ctx.fillStyle = `rgba(203, 213, 225, ${twinkle * 0.5})`
        ctx.fillRect(sx, sy, 1.1, 1.1)
      }
      ctx.restore()

      /* atmosfer */
      const atmo = ctx.createRadialGradient(
        w / 2,
        h / 2,
        radius * 0.94,
        w / 2,
        h / 2,
        radius * 1.22,
      )
      atmo.addColorStop(0, 'rgba(56, 189, 248, 0.30)')
      atmo.addColorStop(0.45, 'rgba(34, 211, 238, 0.10)')
      atmo.addColorStop(1, 'rgba(34, 211, 238, 0)')
      ctx.fillStyle = atmo
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, radius * 1.22, 0, Math.PI * 2)
      ctx.fill()
    }

    /* klip area bumi */
    ctx.save()
    ctx.beginPath()
    if (flat) {
      ctx.rect(0, 0, w, h)
    } else {
      ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2)
    }
    ctx.clip()

    /* samudra */
    if (flat) {
      const oceanFlat = ctx.createLinearGradient(0, 0, 0, h)
      oceanFlat.addColorStop(0, '#052433')
      oceanFlat.addColorStop(0.5, '#08303f')
      oceanFlat.addColorStop(1, '#041a26')
      ctx.fillStyle = oceanFlat
      ctx.fillRect(0, 0, w, h)
    } else {
      const ocean = ctx.createRadialGradient(
        w / 2 - radius * 0.25,
        h / 2 - radius * 0.3,
        radius * 0.1,
        w / 2,
        h / 2,
        radius,
      )
      ocean.addColorStop(0, '#0d4d61')
      ocean.addColorStop(0.55, '#083647')
      ocean.addColorStop(1, '#031c27')
      ctx.fillStyle = ocean
      ctx.fillRect(0, 0, w, h)
    }

    /* graticule */
    ctx.lineWidth = 1
    ctx.strokeStyle = flat ? 'rgba(125, 211, 252, 0.07)' : 'rgba(125, 211, 252, 0.09)'
    for (let lon = -180; lon <= 180; lon += 15) {
      ctx.beginPath()
      let started = false
      for (let lat = -85; lat <= 85; lat += 5) {
        const p = project(lon, lat, view, w, h, mode)
        if (!p) {
          started = false
          continue
        }
        if (!started) {
          ctx.moveTo(p[0], p[1])
          started = true
        } else {
          ctx.lineTo(p[0], p[1])
        }
      }
      ctx.stroke()
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      ctx.beginPath()
      let started = false
      for (let lon = -180; lon <= 180; lon += 5) {
        const p = project(lon, lat, view, w, h, mode)
        if (!p) {
          started = false
          continue
        }
        if (!started) {
          ctx.moveTo(p[0], p[1])
          started = true
        } else {
          ctx.lineTo(p[0], p[1])
        }
      }
      ctx.stroke()
    }

    /* daratan */
    const terrain = mode === 'terrain'
    const landFill = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.9)
    if (terrain) {
      landFill.addColorStop(0, '#6b7a4a')
      landFill.addColorStop(0.45, '#8a7d4f')
      landFill.addColorStop(1, '#6d5738')
    } else {
      landFill.addColorStop(0, '#3f7a52')
      landFill.addColorStop(0.45, '#4f8a56')
      landFill.addColorStop(0.75, '#7d7f45')
      landFill.addColorStop(1, '#6f6a3c')
    }

    const path = new Path2D()
    let hasLand = false
    for (const ring of worldLand) {
      let started = false
      let prevLon = null
      for (let i = 0; i < ring.length; i += 1) {
        const [lon, lat] = ring[i]
        if (flat && prevLon !== null && Math.abs(lon - prevLon) > 180) started = false
        prevLon = lon
        const p = project(lon, lat, view, w, h, mode)
        if (!p) {
          started = false
          continue
        }
        if (!started) {
          path.moveTo(p[0], p[1])
          started = true
          hasLand = true
        } else {
          path.lineTo(p[0], p[1])
        }
      }
    }
    if (hasLand) {
      ctx.fillStyle = landFill
      ctx.save()
      if (terrain) {
        ctx.shadowColor = 'rgba(12, 20, 6, 0.55)'
        ctx.shadowBlur = 8
      }
      ctx.fill(path)
      ctx.restore()

      /* relief / garis pantai */
      ctx.lineWidth = terrain ? 1.1 : 0.8
      ctx.strokeStyle = terrain ? 'rgba(24, 34, 18, 0.55)' : 'rgba(12, 47, 38, 0.55)'
      ctx.stroke(path)

      if (terrain) {
        /* tekstur relief ringan: goresan paralel di dalam daratan. */
        ctx.save()
        ctx.clip(path)
        ctx.strokeStyle = 'rgba(240, 228, 190, 0.09)'
        ctx.lineWidth = 1
        for (let x = -h; x < w + h; x += 7) {
          ctx.beginPath()
          ctx.moveTo(x, 0)
          ctx.lineTo(x + h * 0.35, h)
          ctx.stroke()
        }
        ctx.restore()
      }
    }

    /* planet shading 3D */
    if (!flat) {
      const shade = ctx.createRadialGradient(
        w / 2 - radius * 0.32,
        h / 2 - radius * 0.38,
        radius * 0.05,
        w / 2,
        h / 2,
        radius * 1.05,
      )
      shade.addColorStop(0, 'rgba(255, 255, 255, 0.14)')
      shade.addColorStop(0.35, 'rgba(255, 255, 255, 0)')
      shade.addColorStop(0.82, 'rgba(2, 8, 16, 0.35)')
      shade.addColorStop(1, 'rgba(2, 6, 12, 0.82)')
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, w, h)

      /* lapisan awan */
      if (!terrain) {
        ctx.save()
        for (const cloud of CLOUDS) {
          const lon = cloud.lon + ((time * cloud.speed * 60) % 360)
          const p = projectOrtho(lon, cloud.lat, view, w, h)
          if (!p) continue
          const size = radius * (cloud.r / 100)
          const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], size)
          g.addColorStop(0, `rgba(226, 240, 250, ${cloud.a})`)
          g.addColorStop(0.55, `rgba(203, 232, 248, ${cloud.a * 0.5})`)
          g.addColorStop(1, 'rgba(203, 232, 248, 0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.ellipse(p[0], p[1], size, size * 0.62, 0, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      }
    }

    ctx.restore() /* akhir klip */

    /* tepi globe */
    if (!flat) {
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.35)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2)
      ctx.stroke()
    }

    /* kotak batas area offline (bounding box) */
    if (
      highlightArea &&
      [highlightArea.south, highlightArea.north, highlightArea.west, highlightArea.east].every((v) =>
        Number.isFinite(Number(v)),
      )
    ) {
      const s = Number(highlightArea.south)
      const n = Number(highlightArea.north)
      const we = Number(highlightArea.west)
      const ea = Number(highlightArea.east)
      const corners = [
        project(we, n, view, w, h, mode),
        project(ea, n, view, w, h, mode),
        project(ea, s, view, w, h, mode),
        project(we, s, view, w, h, mode),
      ]
      if (corners.every(Boolean)) {
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(corners[0][0], corners[0][1])
        ctx.lineTo(corners[1][0], corners[1][1])
        ctx.lineTo(corners[2][0], corners[2][1])
        ctx.lineTo(corners[3][0], corners[3][1])
        ctx.closePath()
        ctx.fillStyle = 'rgba(34, 211, 238, 0.14)'
        ctx.fill()
        ctx.setLineDash([6, 4])
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.9)'
        ctx.lineWidth = 1.8
        ctx.stroke()
        ctx.setLineDash([])
        if (highlightArea.label) {
          ctx.font = '600 10.5px Inter, system-ui, sans-serif'
          ctx.fillStyle = 'rgba(165, 243, 252, 0.95)'
          ctx.fillText(String(highlightArea.label), corners[0][0] + 6, corners[0][1] - 6)
        }
        ctx.restore()
      }
    }

    /* marker */
    const markers = []
    for (const event of mappable) {
      const p = project(event.longitude, event.latitude, view, w, h, mode)
      if (!p) continue
      const [x, y] = p
      if (x < -40 || x > w + 40 || y < -40 || y > h + 40) continue
      markers.push({ x, y, event })
    }
    markersRef.current = markers

    const selectedId = selectedEventId ? String(selectedEventId) : null
    const hoveredId = hoverRef.current ? String(hoverRef.current.id) : null

    /* riak untuk kejadian terpilih */
    if (selectedId) {
      const sel = markers.find((m) => String(m.event.id) === selectedId)
      if (sel) {
        for (let i = 0; i < 3; i += 1) {
          const phase = ((time * 0.55 + i * 0.33) % 1)
          const rr = 8 + phase * 34
          ctx.beginPath()
          ctx.arc(sel.x, sel.y, rr, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(34, 211, 238, ${0.5 * (1 - phase)})`
          ctx.lineWidth = 1.6
          ctx.stroke()
        }
        const beacon = ctx.createRadialGradient(sel.x, sel.y, 0, sel.x, sel.y, 18)
        beacon.addColorStop(0, 'rgba(34, 211, 238, 0.55)')
        beacon.addColorStop(1, 'rgba(34, 211, 238, 0)')
        ctx.fillStyle = beacon
        ctx.beginPath()
        ctx.arc(sel.x, sel.y, 18, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    markers.forEach((marker) => {
      const style = markerStyle(marker.event.domain)
      const isSelected = selectedId === String(marker.event.id)
      const isHovered = hoveredId === String(marker.event.id)
      const scale = isSelected || isHovered ? 1.35 : 1
      ctx.save()
      ctx.translate(marker.x, marker.y)
      ctx.scale(scale, scale)
      ctx.shadowColor = hexToRgba(style.color, 0.9)
      ctx.shadowBlur = isSelected ? 16 : 8
      ctx.fillStyle = style.color
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.lineWidth = 1

      if (style.shape === 'triangle') {
        ctx.beginPath()
        ctx.moveTo(0, -8)
        ctx.lineTo(6.5, 5)
        ctx.lineTo(-6.5, 5)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      } else if (style.shape === 'diamond') {
        ctx.beginPath()
        ctx.moveTo(0, -7)
        ctx.lineTo(6, 0)
        ctx.lineTo(0, 7)
        ctx.lineTo(-6, 0)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      } else {
        ctx.beginPath()
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(0, 0, 9.5, 0, Math.PI * 2)
        ctx.strokeStyle = hexToRgba(style.color, 0.5)
        ctx.lineWidth = 1
        ctx.stroke()
      }
      ctx.restore()
    })

    setReady(true)
  }, [mappable, mode, selectedEventId, highlightArea])

  /* --------------------------- animasi --------------------------- */

  useEffect(() => {
    const loop = () => {
      draw()
      animRef.current = window.requestAnimationFrame(loop)
    }
    animRef.current = window.requestAnimationFrame(loop)
    return () => {
      if (animRef.current) window.cancelAnimationFrame(animRef.current)
    }
  }, [draw])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const observer = new ResizeObserver(() => draw())
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [draw])

  /* --------------------------- flyTo --------------------------- */

  useEffect(() => {
    if (!focusEvent) return
    const target = {
      lon: Number(focusEvent.longitude),
      lat: Number(focusEvent.latitude),
    }
    if (!Number.isFinite(target.lon) || !Number.isFinite(target.lat)) return
    const view = viewRef.current
    const from = { lon: view.lon, lat: view.lat, zoom: view.zoom }
    const start = performance.now()
    if (focusAnimRef.current) window.cancelAnimationFrame(focusAnimRef.current)

    const step = () => {
      const t = Math.min((performance.now() - start) / 700, 1)
      const ease = 1 - (1 - t) ** 3
      // Ambil jalur terpendek untuk bujur.
      let deltaLon = target.lon - from.lon
      if (deltaLon > 180) deltaLon -= 360
      if (deltaLon < -180) deltaLon += 360
      view.lon = from.lon + deltaLon * ease
      view.lat = from.lat + (target.lat - from.lat) * ease
      view.zoom = from.zoom + (Math.max(from.zoom, 1.35) - from.zoom) * ease
      if (t < 1) {
        focusAnimRef.current = window.requestAnimationFrame(step)
      } else {
        setZoomLabel(Math.round(view.zoom * 100))
      }
    }
    focusAnimRef.current = window.requestAnimationFrame(step)
    return () => {
      if (focusAnimRef.current) window.cancelAnimationFrame(focusAnimRef.current)
    }
  }, [focusEvent])

  /* --------------------------- input --------------------------- */

  const hitTest = useCallback((x, y) => {
    let best = null
    let bestDist = 16
    for (const marker of markersRef.current) {
      const dist = Math.hypot(marker.x - x, marker.y - y)
      if (dist < bestDist) {
        best = marker
        bestDist = dist
      }
    }
    return best
  }, [])

  const handlePointerDown = (event) => {
    dragRef.current = {
      active: true,
      moved: false,
      x: event.clientX,
      y: event.clientY,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const handlePointerMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top

    if (dragRef.current.active) {
      const dx = event.clientX - dragRef.current.x
      const dy = event.clientY - dragRef.current.y
      if (Math.abs(dx) + Math.abs(dy) > 3) dragRef.current.moved = true
      const view = viewRef.current
      const factor = mode === '2d' ? 0.55 : 0.32
      view.lon -= (dx * factor) / view.zoom
      view.lat += (dy * factor) / view.zoom
      if (mode !== '2d') view.lat = Math.max(-70, Math.min(70, view.lat))
      if (view.lon > 180) view.lon -= 360
      if (view.lon < -180) view.lon += 360
      dragRef.current.x = event.clientX
      dragRef.current.y = event.clientY
      return
    }

    const hit = hitTest(x, y)
    hoverRef.current = hit ? hit.event : null
    if (hit) {
      setHovered({ x: hit.x, y: hit.y, event: hit.event })
    } else if (hovered) {
      setHovered(null)
    }
  }

  const endDrag = (event) => {
    if (!dragRef.current.active) return
    const wasMoved = dragRef.current.moved
    dragRef.current.active = false
    if (!wasMoved) {
      const rect = event.currentTarget.getBoundingClientRect()
      const hit = hitTest(event.clientX - rect.left, event.clientY - rect.top)
      if (hit && onSelectEvent) onSelectEvent(hit.event)
    }
  }

  const handleWheel = (event) => {
    event.preventDefault()
    const view = viewRef.current
    const next = Math.max(0.65, Math.min(3.2, view.zoom * (event.deltaY > 0 ? 0.92 : 1.08)))
    view.zoom = next
    setZoomLabel(Math.round(next * 100))
  }

  const zoomBy = (delta) => {
    const view = viewRef.current
    view.zoom = Math.max(0.65, Math.min(3.2, view.zoom + delta))
    setZoomLabel(Math.round(view.zoom * 100))
  }

  const resetView = () => {
    const view = viewRef.current
    view.lon = HOME.lon
    view.lat = HOME.lat
    view.zoom = 1
    setZoomLabel(100)
  }

  return (
    <div ref={wrapRef} className={`relative h-full w-full overflow-hidden ${className}`}>
      <canvas
        ref={canvasRef}
        className="h-full w-full touch-none select-none"
        style={{ cursor: dragRef.current.active ? 'grabbing' : 'grab' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerLeave={(event) => {
          dragRef.current.active = false
          hoverRef.current = null
          setHovered(null)
          endDrag(event)
        }}
        onWheel={handleWheel}
        role="img"
        aria-label={`Peta ${mode.toUpperCase()} lokasi kejadian geologi Indonesia`}
      />

      {!ready ? (
        <div className="absolute inset-0 flex items-center justify-center bg-surface-deep/60">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-surface-border border-t-accent" />
        </div>
      ) : null}

      {/* Tooltip marker */}
      {hovered ? (
        <div
          className="pointer-events-none absolute z-20 max-w-[220px] -translate-x-1/2 -translate-y-full rounded-lg border border-white/10 bg-[#040c16]/95 px-2.5 py-1.5 text-[11px] leading-snug text-slate-200 shadow-panel"
          style={{ left: hovered.x, top: hovered.y - 14 }}
        >
          <span className="block font-semibold text-slate-100">
            {hovered.event.title ?? 'Kejadian'}
          </span>
          <span className="text-slate-400">{hovered.event.domainLabel ?? ''}</span>
        </div>
      ) : null}

      {/* Kontrol zoom */}
      <div className="absolute bottom-4 right-4 z-10 flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#050e18]/80 backdrop-blur">
        <button
          type="button"
          onClick={() => zoomBy(0.2)}
          className="flex h-8 w-8 items-center justify-center text-slate-300 transition hover:bg-white/10 hover:text-accent"
          aria-label="Perbesar peta"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => zoomBy(-0.2)}
          className="flex h-8 w-8 items-center justify-center border-t border-white/10 text-slate-300 transition hover:bg-white/10 hover:text-accent"
          aria-label="Perkecil peta"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" d="M5 12h14" />
          </svg>
        </button>
        <button
          type="button"
          onClick={resetView}
          className="flex h-8 w-8 items-center justify-center border-t border-white/10 text-[9px] font-semibold text-slate-400 transition hover:bg-white/10 hover:text-accent"
          aria-label="Kembalikan tampilan"
          title={`Zoom ${zoomLabel}% — klik untuk reset`}
        >
          {zoomLabel}
        </button>
      </div>

      {/* Kompas */}
      <div className="pointer-events-none absolute right-4 top-4 z-10 flex h-11 w-11 flex-col items-center justify-center rounded-full border border-white/15 bg-[#050e18]/75 text-[9px] font-semibold text-slate-300 backdrop-blur">
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-accent" fill="currentColor" aria-hidden="true">
          <path d="M12 3 16 12h-8L12 3Z" opacity="0.9" />
        </svg>
        <span className="-mt-0.5 tracking-widest">N</span>
      </div>

      {/* Legenda domain */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-[#050e18]/70 px-3 py-1.5 text-[10px] text-slate-300 backdrop-blur">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rotate-45 bg-rose-400" /> Letusan
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Gempa
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 bg-emerald-400" style={{ clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)' }} /> Gerakan tanah
        </span>
        <span className="text-slate-500">{mappable.length} titik</span>
      </div>

      {selectedEvent ? (
        <div className="pointer-events-none absolute left-4 top-4 z-10 rounded-lg border border-accent/30 bg-accent/10 px-2.5 py-1 text-[10px] font-semibold text-accent backdrop-blur">
          Fokus: {selectedEvent.title ?? 'kejadian terpilih'}
        </div>
      ) : null}
    </div>
  )
}
