/**
 * MapPanel — bingkai peta GeoTron.
 *
 * Pakai CesiumMap (globe terrain Cesium Ion) sebagai renderer utama.
 * Mendukung mode layar penuh (Fullscreen API dengan fallback viewport penuh)
 * lewat tombol di sudut peta serta tombol Escape untuk keluar.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import CesiumMap from './CesiumMap.jsx'
import GlobeMap from './GlobeMap.jsx'
import useOnlineStatus from '../../hooks/useOnlineStatus.js'

export default function MapPanel({
  events = [],
  selectedEventId = null,
  onSelectEvent,
  focusEvent = null,
  comparisonLine = null,
  highlightArea = null,
  height = '60vh',
  className = '',
  fullscreenButtonClassName = 'top-3 right-3',
  children,
}) {
  const panelRef = useRef(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [cesiumFailed, setCesiumFailed] = useState(false)
  const online = useOnlineStatus()
  const showOfflineGlobe = !online || cesiumFailed

  const enterFullscreen = useCallback(async () => {
    setIsFullscreen(true)
    const el = panelRef.current
    if (el?.requestFullscreen && document.fullscreenElement !== el) {
      try {
        await el.requestFullscreen()
      } catch {
        // Fallback ke mode layar penuh CSS (fixed inset-0) jika ditolak browser.
      }
    }
  }, [])

  const exitFullscreen = useCallback(async () => {
    setIsFullscreen(false)
    if (document.fullscreenElement === panelRef.current && document.exitFullscreen) {
      try {
        await document.exitFullscreen()
      } catch {
        // Abaikan jika browser sudah keluar dari fullscreen.
      }
    }
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      exitFullscreen()
    } else {
      enterFullscreen()
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen])

  useEffect(() => {
    const onFullscreenChange = () => {
      const el = panelRef.current
      if (!el) return
      setIsFullscreen(document.fullscreenElement === el)
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  useEffect(() => {
    if (!isFullscreen) return undefined

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        exitFullscreen()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isFullscreen, exitFullscreen])

  useEffect(() => {
    const el = panelRef.current
    return () => {
      if (el && document.fullscreenElement === el && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {})
      }
    }
  }, [])

  return (
    <div
      ref={panelRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[60] overflow-hidden bg-surface-deep'
          : `relative overflow-hidden rounded-card border border-surface-border ${className}`
      }
      style={isFullscreen ? undefined : { height }}
      role="region"
      aria-label="Peta 3D GeoTron"
    >
      {!showOfflineGlobe ? (
        <CesiumMap
          events={events}
          selectedEventId={selectedEventId}
          onSelectEvent={onSelectEvent}
          focusEvent={focusEvent}
          comparisonLine={comparisonLine}
          highlightArea={highlightArea}
          onRenderError={() => setCesiumFailed(true)}
        />
      ) : (
        <>
          <GlobeMap
            events={events}
            selectedEventId={selectedEventId}
            onSelectEvent={onSelectEvent}
            focusEvent={focusEvent}
            highlightArea={highlightArea}
            mode="3d"
          />
          <div className="pointer-events-none absolute bottom-3 left-3 z-30 rounded-xl border border-amber-400/30 bg-[#070f1b]/85 px-2.5 py-1 text-[10.5px] font-medium text-amber-200 backdrop-blur-xl">
            Mode Peta 3D Offline · Menampilkan marker dari IndexedDB
          </div>
        </>
      )}

      <button
        type="button"
        onClick={toggleFullscreen}
        aria-pressed={isFullscreen}
        aria-label={
          isFullscreen
            ? 'Keluar dari tampilan layar penuh'
            : 'Tampilkan peta dalam layar penuh'
        }
        title={isFullscreen ? 'Keluar layar penuh (Esc)' : 'Layar penuh'}
        className={`absolute z-30 flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#070f1b]/85 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 shadow-panel backdrop-blur-xl transition hover:border-accent/50 hover:text-accent ${fullscreenButtonClassName}`}
      >
        {isFullscreen ? (
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 9V4.5M9 9H4.5M9 9 3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5 5.25 5.25"
            />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15"
            />
          </svg>
        )}
        <span>{isFullscreen ? 'Keluar penuh' : 'Layar penuh'}</span>
      </button>

      {children ? (
        <div className="pointer-events-none absolute inset-0 z-10">
          {children}
        </div>
      ) : null}
    </div>
  )
}
