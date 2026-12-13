import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Page from '../components/layout/Page.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import MapPanel from '../components/map/MapPanel.jsx'
import StatCards from '../components/dashboard/StatCards.jsx'
import LocationPanel from '../components/dashboard/LocationPanel.jsx'
import RecentEvents from '../components/dashboard/RecentEvents.jsx'
import SystemStatus from '../components/dashboard/SystemStatus.jsx'
import QuickAccess from '../components/dashboard/QuickAccess.jsx'
import useEvents from '../hooks/useEvents.js'
import useOnlineStatus from '../hooks/useOnlineStatus.js'
import { hasCoordinates } from '../services/events.js'

const BUCKET_MS = 2 * 60 * 60 * 1000
const BUCKET_COUNT = 12

function buildActivitySeries(events) {
  const buckets = Array.from({ length: BUCKET_COUNT }, () => ({ count: 0 }))
  const now = Date.now()
  for (const event of events) {
    if (!event.occurredAt) continue
    const time = new Date(event.occurredAt).getTime()
    if (Number.isNaN(time)) continue
    const diff = now - time
    if (diff < 0 || diff > BUCKET_MS * BUCKET_COUNT) continue
    const index = BUCKET_COUNT - 1 - Math.floor(diff / BUCKET_MS)
    if (index >= 0 && index < BUCKET_COUNT) buckets[index].count += 1
  }
  return buckets
}

export default function DashboardPage() {
  const { events, meta, isLoading, isError, error, refetch, dataUpdatedAt } = useEvents()
  const online = useOnlineStatus()
  const [selectedId, setSelectedId] = useState(null)
  const [hasInteracted, setHasInteracted] = useState(false)

  const mappableEvents = useMemo(() => events.filter(hasCoordinates), [events])

  const counts = useMemo(() => {
    const result = { eruption: 0, earthquake: 0, ground_movement: 0 }
    for (const event of events) {
      if (event.domain in result) result[event.domain] += 1
    }
    return result
  }, [events])

  const series = useMemo(() => buildActivitySeries(events), [events])

  // Kejadian terpilih: pilihan pengguna, atau kejadian terbaru sebagai awalan.
  const selectedEvent = useMemo(() => {
    if (selectedId) {
      return mappableEvents.find((event) => String(event.id) === String(selectedId)) ?? null
    }
    return mappableEvents[0] ?? null
  }, [mappableEvents, selectedId])

  // Sinkronkan pilihan dengan data baru tanpa menimpa pilihan pengguna.
  useEffect(() => {
    if (selectedId && !mappableEvents.some((event) => String(event.id) === String(selectedId))) {
      setSelectedId(null)
    }
  }, [mappableEvents, selectedId])

  const handleSelect = (event) => {
    if (!event) return
    setSelectedId(String(event.id))
    setHasInteracted(true)
  }

  const staleCache = meta?.cache === 'stale'

  if (isError) {
    return (
      <Page>
        <ErrorState
          title="Tidak dapat memuat data kejadian"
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
    <Page>
      <div className="flex flex-col gap-4">
        <StatCards counts={counts} total={events.length} loading={isLoading} />

        {/* Baris meta data */}
        <div className="-mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span>
            <span className="font-semibold text-slate-200">{events.length}</span> kejadian dimuat
          </span>
          {meta?.cache ? (
            staleCache ? (
              <Badge tone="warning">cache lama (stale)</Badge>
            ) : (
              <Badge tone="neutral">cache: {String(meta.cache)}</Badge>
            )
          ) : null}
          {meta?.has_more ? <Badge tone="info">ada halaman lanjut</Badge> : null}
          <span className="ml-auto hidden items-center gap-1.5 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            Sumber resmi MAGMA Indonesia (PVMBG)
          </span>
        </div>

        {/* Peta utama + panel informasi lokasi */}
        <MapPanel
          events={mappableEvents}
          selectedEventId={selectedEvent ? String(selectedEvent.id) : null}
          onSelectEvent={handleSelect}
          focusEvent={hasInteracted ? selectedEvent : null}
          height="clamp(380px, 54vh, 560px)"
          fullscreenButtonClassName="top-3 right-3 lg:right-[324px]"
        >
          <div className="pointer-events-none absolute inset-y-3 right-3 z-20 hidden w-[300px] lg:block">
            <div className="pointer-events-auto h-full overflow-y-auto no-scrollbar">
              <LocationPanel event={selectedEvent} />
            </div>
          </div>
        </MapPanel>

        {/* Panel informasi lokasi untuk layar kecil */}
        <div className="lg:hidden">
          <LocationPanel event={selectedEvent} />
        </div>

        {/* Tiga panel bawah */}
        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr_1fr]">
          <RecentEvents events={events} loading={isLoading} />
          <SystemStatus
            online={online}
            backendOk={!isError}
            loading={isLoading}
            lastSync={meta?.fetched_at ?? dataUpdatedAt}
            series={series}
          />
          <QuickAccess />
        </div>

        <p className="text-center text-[10.5px] text-slate-600">
          Data kejadian berasal dari MAGMA Indonesia. Waktu yang ditampilkan adalah waktu
          kejadian dari sumber, bukan waktu pengambilan data.
          {' · '}
          <Link to="/events" className="text-accent/80 hover:text-accent hover:underline">
            Lihat seluruh kejadian
          </Link>
        </p>
      </div>
    </Page>
  )
}
