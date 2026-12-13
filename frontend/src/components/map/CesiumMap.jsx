/**
 * CesiumMap — globe 3D terrain nyata menggunakan Cesium Ion.
 *
 * Catatan penting:
 * - Komponen ini TIDAK kompatibel dengan React StrictMode (double-invoke
 *   useEffect menyebabkan Viewer crash). StrictMode sudah dinonaktifkan
 *   di main.jsx.
 * - Token Cesium Ion diambil dari VITE_CESIUM_ION_TOKEN di .env.
 */
import { useEffect, useRef } from 'react'
import {
  Viewer,
  Ion,
  Cartesian3,
  Rectangle,
  Terrain,
  Color,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  VerticalOrigin,
  HeightReference,
  NearFarScalar,
  LabelStyle,
  defined,
} from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'

const DOMAIN_COLOR = {
  eruption:        Color.fromCssColorString('#fb7185'),
  earthquake:      Color.fromCssColorString('#f59e0b'),
  ground_movement: Color.fromCssColorString('#34d399'),
}

function domainColor(domain) {
  return DOMAIN_COLOR[domain] ?? Color.fromCssColorString('#94a3b8')
}

export default function CesiumMap({
  events = [],
  selectedEventId = null,
  onSelectEvent,
  focusEvent = null,
  comparisonLine = null,
  highlightArea = null,
  onRenderError,
}) {
  const containerRef  = useRef(null)
  const viewerRef     = useRef(null)
  const handlerRef    = useRef(null)
  const lineEntityRef = useRef([])
  const areaEntityRef = useRef(null)
  const prevFocusKey  = useRef(null)
  const onSelectRef   = useRef(onSelectEvent)
  const onErrorRef    = useRef(onRenderError)

  // Simpan callback terbaru tanpa memicu re-create viewer
  useEffect(() => { onSelectRef.current = onSelectEvent }, [onSelectEvent])
  useEffect(() => { onErrorRef.current = onRenderError }, [onRenderError])

  /* ---- Inisialisasi Viewer — hanya sekali ---- */
  useEffect(() => {
    if (!containerRef.current) return
    if (viewerRef.current) return // sudah ada, skip

    Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_ION_TOKEN ?? ''

    let viewer
    try {
      viewer = new Viewer(containerRef.current, {
        terrain:              Terrain.fromWorldTerrain(),
        showRenderLoopErrors: false,
        animation:            false,
        timeline:             false,
        geocoder:             false,
        sceneModePicker:      false,
        navigationHelpButton: false,
        baseLayerPicker:      false,
        fullscreenButton:     false,
        homeButton:           false,
        infoBox:              false,
        selectionIndicator:   false,
        creditContainer:      Object.assign(document.createElement('div'), {
          style: 'display:none',
        }),
      })
    } catch (err) {
      console.error('[CesiumMap] Gagal inisialisasi Viewer:', err)
      onErrorRef.current?.()
      return
    }

    const removeRenderErrorListener = viewer.scene.renderError.addEventListener(() => {
      onErrorRef.current?.()
    })

    viewer.scene.globe.depthTestAgainstTerrain = true
    viewer.scene.verticalExaggeration = 2.0

    // Fokus awal: Indonesia dari ketinggian
    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(118, -2.5, 3_200_000),
      orientation: { heading: 0, pitch: -Math.PI / 4, roll: 0 },
      duration: 2.5,
    })

    viewerRef.current = viewer

    const observer = new ResizeObserver(() => {
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.resize()
      }
    })
    observer.observe(containerRef.current)

    return () => {
      removeRenderErrorListener?.()
      observer.disconnect()
      handlerRef.current?.destroy()
      handlerRef.current = null
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.destroy()
      }
      viewerRef.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- Sync marker saat events / selectedEventId berubah ---- */
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || viewer.isDestroyed()) return

    for (const entity of lineEntityRef.current) {
      viewer.entities.remove(entity)
    }
    lineEntityRef.current = []
    viewer.entities.removeAll()
    handlerRef.current?.destroy()

    const mappable = events.filter(
      (ev) => ev.latitude !== null && ev.longitude !== null,
    )

    mappable.forEach((ev) => {
      const color      = domainColor(ev.domain)
      const isSelected = String(ev.id) === String(selectedEventId)

      viewer.entities.add({
        id:       String(ev.id),
        name:     ev.title ?? String(ev.id),
        position: Cartesian3.fromDegrees(
          Number(ev.longitude),
          Number(ev.latitude),
        ),
        point: {
          pixelSize:    isSelected ? 20 : 13,
          color,
          outlineColor: Color.WHITE.withAlpha(0.9),
          outlineWidth: isSelected ? 3 : 2,
          heightReference:          HeightReference.CLAMP_TO_GROUND,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new NearFarScalar(1e4, 1.4, 4e6, 0.6),
        },
        label: {
          text:        ev.title ?? String(ev.id),
          font:        'bold 13px Inter, sans-serif',
          fillColor:   Color.WHITE,
          outlineColor: Color.BLACK,
          outlineWidth: 3,
          style:        LabelStyle.FILL_AND_OUTLINE,
          pixelOffset:  Cartesian3.fromElements(0, -28, 0),
          verticalOrigin: VerticalOrigin.BOTTOM,
          heightReference:          HeightReference.CLAMP_TO_GROUND,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          translucencyByDistance:   new NearFarScalar(5e5, 1, 2e6, 0),
          show: isSelected,
        },
      })
    })

    // Klik marker
    const handler = new ScreenSpaceEventHandler(viewer.scene.canvas)
    handler.setInputAction((movement) => {
      const picked = viewer.scene.pick(movement.position)
      if (!defined(picked) || !defined(picked.id)) return
      const entityId = picked.id?.id ?? picked.id
      const hit = mappable.find((ev) => String(ev.id) === String(entityId))
      if (hit && onSelectRef.current) onSelectRef.current(hit)
    }, ScreenSpaceEventType.LEFT_CLICK)

    handlerRef.current = handler
  }, [events, selectedEventId])

  /* ---- Garis perbandingan dua lokasi (opsional untuk Wrapped) ---- */
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || viewer.isDestroyed()) return

    for (const entity of lineEntityRef.current) {
      viewer.entities.remove(entity)
    }
    lineEntityRef.current = []

    if (
      !comparisonLine?.from ||
      !comparisonLine?.to ||
      comparisonLine.from.latitude === null ||
      comparisonLine.from.longitude === null ||
      comparisonLine.to.latitude === null ||
      comparisonLine.to.longitude === null
    ) {
      return
    }

    const fromPos = Cartesian3.fromDegrees(
      Number(comparisonLine.from.longitude),
      Number(comparisonLine.from.latitude),
    )
    const toPos = Cartesian3.fromDegrees(
      Number(comparisonLine.to.longitude),
      Number(comparisonLine.to.latitude),
    )

    const line = viewer.entities.add({
      polyline: {
        positions: [fromPos, toPos],
        width: 3,
        material: Color.fromCssColorString('#22d3ee').withAlpha(0.85),
        clampToGround: false,
      },
    })
    const pointA = viewer.entities.add({
      position: fromPos,
      point: {
        pixelSize: 14,
        color: Color.fromCssColorString('#22d3ee'),
        outlineColor: Color.WHITE,
        outlineWidth: 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    })
    const pointB = viewer.entities.add({
      position: toPos,
      point: {
        pixelSize: 14,
        color: Color.fromCssColorString('#f59e0b'),
        outlineColor: Color.WHITE,
        outlineWidth: 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    })
    lineEntityRef.current = [line, pointA, pointB]
  }, [comparisonLine, events, selectedEventId])

  /* ---- Kotak batas area offline (highlightArea) ---- */
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || viewer.isDestroyed()) return

    if (areaEntityRef.current) {
      viewer.entities.remove(areaEntityRef.current)
      areaEntityRef.current = null
    }

    if (
      !highlightArea ||
      ![highlightArea.west, highlightArea.south, highlightArea.east, highlightArea.north].every(
        (v) => Number.isFinite(Number(v)),
      )
    ) {
      return
    }

    areaEntityRef.current = viewer.entities.add({
      name: highlightArea.label ?? 'Area Offline',
      rectangle: {
        coordinates: Rectangle.fromDegrees(
          Number(highlightArea.west),
          Number(highlightArea.south),
          Number(highlightArea.east),
          Number(highlightArea.north),
        ),
        material: Color.fromCssColorString('#22d3ee').withAlpha(0.14),
        outline: true,
        outlineColor: Color.fromCssColorString('#22d3ee').withAlpha(0.9),
        outlineWidth: 2,
      },
    })
  }, [highlightArea, events, selectedEventId])

  /* ---- FlyTo saat focusEvent berubah ---- */
  useEffect(() => {
    if (!focusEvent) return
    const key = `${focusEvent.id ?? 'focus'}:${focusEvent.latitude}:${focusEvent.longitude}:${focusEvent.altitude ?? 80_000}:${focusEvent.nonce ?? ''}`
    if (key === prevFocusKey.current) return
    prevFocusKey.current = key

    const viewer = viewerRef.current
    if (!viewer || viewer.isDestroyed()) return
    if (focusEvent.latitude === null || focusEvent.longitude === null) return

    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(
        Number(focusEvent.longitude),
        Number(focusEvent.latitude),
        Number(focusEvent.altitude ?? 80_000),
      ),
      orientation: { heading: 0, pitch: -Math.PI / 4, roll: 0 },
      duration: 1.8,
    })
  }, [focusEvent])

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%' }}
      aria-label="Peta 3D Cesium — lokasi kejadian geologi Indonesia"
    />
  )
}
