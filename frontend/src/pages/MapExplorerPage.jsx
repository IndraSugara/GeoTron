/**
 * 3D Map Explorer.
 *
 * Peta interaktif penuh dengan dua panel overlay: daftar kejadian di kiri dan
 * kartu "Informasi Lokasi" di kanan. Pilihan marker disinkronkan ke query
 * param ?event= agar status peta dapat dibagikan lewat URL.
 */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Page from '../components/layout/Page.jsx'
import MapPanel from '../components/map/MapPanel.jsx'
import LocationPanel from '../components/dashboard/LocationPanel.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import useEvents from '../hooks/useEvents.js'
import { hasCoordinates } from '../services/events.js'
import { listSavedAreas } from '../services/offline.js'
import { formatDateTime } from '../utils/format.js'

const DOMAIN_DOT = {
  eruption: 'bg-rose-400',
  earthquake: 'bg-amber-400',
  ground_movement: 'bg-emerald-400',
}

export default function MapExplorerPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { events, isLoading, isError, error, refetch, dataUpdatedAt } = useEvents()
  const [activeArea, setActiveArea] = useState(null)

  const selectedId = searchParams.get('event')
  const areaId = searchParams.get('area')

  useEffect(() => {
    let alive = true
    if (!areaId) {
      Promise.resolve().then(() => {
        if (alive) setActiveArea(null)
      })
      return () => {
        alive = false
      }
    }
    listSavedAreas()
      .then((areas) => {
        if (!alive) return
        const found = areas.find((a) => String(a.id) === String(areaId)) ?? null
        setActiveArea(found)
      })
      .catch(() => {
        if (alive) setActiveArea(null)
      })
    return () => {
      alive = false
    }
  }, [areaId])

  const mappableEvents = useMemo(() => {
    const valid = events.filter(hasCoordinates)
    if (!activeArea) return valid
    return valid.filter(
      (ev) =>
        ev.latitude >= activeArea.south &&
        ev.latitude <= activeArea.north &&
        ev.longitude >= activeArea.west &&
        ev.longitude <= activeArea.east,
    )
  }, [events, activeArea])

  const selectedEvent =
    (selectedId && mappableEvents.find((event) => String(event.id) === selectedId)) || null

  const areaFocusPoint = useMemo(() => {
    if (!activeArea || selectedEvent) return null
    return {
      id: `area-${activeArea.id}`,
      latitude: (Number(activeArea.south) + Number(activeArea.north)) / 2,
      longitude: (Number(activeArea.west) + Number(activeArea.east)) / 2,
      altitude: 420_000,
    }
  }, [activeArea, selectedEvent])

  const clearAreaFilter = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('area')
        return next
      },
      { replace: true },
    )
  }

  const handleSelectEvent = (event) => {
    if (!event) return
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('event', String(event.id))
        return next
      },
      { replace: true },
    )
  }

  if (isError) {
    return (
      <Page title="Peta 3D" subtitle="Eksplorasi lokasi kejadian pada peta Indonesia">
        <ErrorState
          title="Data peta belum tersedia"
          message={error?.message}
          action={
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              Coba lagi
            </Button>
          }
        />
      </Page>
    )
  }

  return (
    <Page
      title="Peta 3D"
      subtitle="Eksplorasi lokasi kejadian pada peta Indonesia"
      lastUpdated={isLoading ? null : dataUpdatedAt}
      lastUpdatedLabel="Diambil"
      actions={
        isLoading ? (
          <span className="flex items-center gap-2 text-[10.5px] text-slate-400">
            <Spinner className="h-3 w-3" /> memuat
          </span>
        ) : (
          <span className="hidden items-center gap-1.5 rounded-pill border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-slate-400 sm:flex">
            <span className="font-semibold text-slate-200">{mappableEvents.length}</span> titik
          </span>
        )
      }
    >
      {mappableEvents.length === 0 && !isLoading ? (
        <EmptyState
          title="Belum ada kejadian berkoordinat"
          description="Marker peta memerlukan data koordinat dari backend."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {activeArea ? (
            <div className="panel flex flex-wrap items-center justify-between gap-2 border-accent/30 bg-accent/[0.06] px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="info">Area Offline Aktif</Badge>
                <span className="font-semibold text-slate-100">{activeArea.label}</span>
                <span className="text-slate-400">
                  ({mappableEvents.length} kejadian di dalam bounding box)
                </span>
              </div>
              <Button size="sm" variant="secondary" onClick={clearAreaFilter}>
                Tampilkan Semua Wilayah
              </Button>
            </div>
          ) : null}

          <MapPanel
            events={mappableEvents}
            selectedEventId={selectedId}
            onSelectEvent={handleSelectEvent}
            focusEvent={selectedEvent ?? areaFocusPoint}
            highlightArea={activeArea}
            height="min(calc(100vh - 230px), 760px)"
            fullscreenButtonClassName="top-3 right-3 lg:right-[314px]"
          >
            {/* Daftar kejadian di peta */}
            <div className="pointer-events-none absolute inset-y-3 left-3 z-20 hidden w-[250px] xl:block">
              <div className="glass pointer-events-auto flex h-full flex-col overflow-hidden">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2">
                  <p className="text-[11px] font-semibold text-slate-200">Kejadian di peta</p>
                  <span className="text-[10px] text-slate-500">{mappableEvents.length}</span>
                </div>
                <ul className="flex-1 space-y-0.5 overflow-y-auto p-1.5">
                  {mappableEvents.map((event) => {
                    const active = String(event.id) === selectedId
                    return (
                      <li key={String(event.id)}>
                        <button
                          type="button"
                          onClick={() => handleSelectEvent(event)}
                          className={`w-full rounded-lg px-2 py-1.5 text-left transition ${
                            active
                              ? 'bg-accent/12 text-accent'
                              : 'text-slate-300 hover:bg-white/[0.05] hover:text-slate-100'
                          }`}
                        >
                          <span className="flex items-start gap-1.5">
                            <span
                              className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                                DOMAIN_DOT[event.domain] ?? 'bg-slate-400'
                              }`}
                            />
                            <span className="min-w-0">
                              <span className="block truncate text-[11px] font-medium">
                                {event.title ?? `Kejadian ${event.id}`}
                              </span>
                              <span className="block truncate text-[9.5px] text-slate-500">
                                {formatDateTime(event.occurredAt)}
                              </span>
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </div>

            {/* Panel informasi lokasi */}
            <div className="pointer-events-none absolute inset-y-3 right-3 z-20 hidden w-[290px] lg:block">
              <div className="pointer-events-auto h-full overflow-y-auto no-scrollbar">
                <LocationPanel event={selectedEvent} />
              </div>
            </div>
          </MapPanel>

          {/* Tampilan layar kecil */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="lg:hidden">
              <LocationPanel event={selectedEvent} />
            </div>
            <div className="panel p-3 xl:hidden">
              <p className="mb-2 text-[11px] font-semibold text-slate-200">
                Kejadian di peta ({mappableEvents.length})
              </p>
              <ul className="max-h-64 space-y-0.5 overflow-y-auto">
                {mappableEvents.map((event) => (
                  <li key={String(event.id)}>
                    <button
                      type="button"
                      onClick={() => handleSelectEvent(event)}
                      className={`w-full rounded-lg px-2 py-1.5 text-left text-[11px] transition ${
                        String(event.id) === selectedId
                          ? 'bg-accent/12 text-accent'
                          : 'text-slate-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="block truncate font-medium">
                        {event.title ?? `Kejadian ${event.id}`}
                      </span>
                      <span className="block truncate text-[9.5px] text-slate-500">
                        {formatDateTime(event.occurredAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </Page>
  )
}
