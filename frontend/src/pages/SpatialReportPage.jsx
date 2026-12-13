/**
 * Spatial Context Report (Tahap 7).
 *
 * Alur: pengguna memilih kejadian berkoordinat (disinkronkan ke query param
 * ?event= agar bisa dibagikan lewat URL) atau memasukkan koordinat manual,
 * lalu halaman menampilkan konteks lokasi resmi dari backend
 * (proxy /api/public/geohazard/my-location MAGMA): wilayah administratif
 * serta zona bahaya (KRB gunung api, advisory vulkanik, gerakan tanah,
 * gempa, tsunami) apa adanya. Zona null = titik berada di luar zona
 * terpetakan; halaman menampilkannya demikian, bukan menyembunyikannya.
 *
 * Kartu 'Ringkasan laporan' menampilkan hasil /events/{id}/spatial-report
 * dari modul Orang 5 bila backend sudah menyediakannya; jika respons
 * menandakan endpoint belum tersedia, tampil status menunggu modul —
 * tanpa konten karangan.
 */
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Page from '../components/layout/Page.jsx'
import { Card, CardHeader } from '../components/ui/Card.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import useEvents from '../hooks/useEvents.js'
import useSpatialContext from '../hooks/useSpatialContext.js'
import { hasCoordinates } from '../services/events.js'
import { formatCoordinate } from '../utils/format.js'

/* Rentang koordinat Indonesia sesuai dokumentasi my-location MAGMA. */
const LAT_MIN = -11.5
const LAT_MAX = 6.5
const LNG_MIN = 94.5
const LNG_MAX = 141.5

function ZoneRow({ label, children }) {
  return (
    <div className="border-t border-slate-800 py-2.5 first:border-t-0">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mt-0.5 text-sm text-slate-100">{children}</div>
    </div>
  )
}

function ZoneText({ value }) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-slate-500">Di luar zona terpetakan</span>
  }
  return <span>{String(value)}</span>
}

function LocationContextCard({ context, coordinateLabel }) {
  return (
    <Card className="p-4">
          <CardHeader
            title="Konteks Lokasi Resmi"
        description={`Zona bahaya dan wilayah administratif pada titik ${coordinateLabel}, sesuai respons MAGMA.`}
      />
      <ZoneRow label="Provinsi">
        <ZoneText value={context?.provinsi} />
      </ZoneRow>
      <ZoneRow label="Kabupaten / Kota">
        <ZoneText value={context?.kab_kota} />
      </ZoneRow>
      <ZoneRow label="Zona KRB gunung api">
        {context?.volcano ? (
          <div>
            <p className="font-medium">
              {String(context.volcano.namobj ?? '-')} — level KRB{' '}
              {String(context.volcano.indga ?? '-')}
            </p>
            {context.volcano.remark ? (
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {String(context.volcano.remark)}
              </p>
            ) : null}
          </div>
        ) : (
          <span className="text-slate-500">Di luar zona terpetakan</span>
        )}
      </ZoneRow>
      <ZoneRow label="Advisory vulkanik (non-KRB)">
        {context?.volcano_advisory ? (
          <p className="text-xs leading-relaxed text-slate-300">
            {String(context.volcano_advisory.remark ?? '-')}
          </p>
        ) : (
          <span className="text-slate-500">Tidak ada advisory pada titik ini</span>
        )}
      </ZoneRow>
      <ZoneRow label="Zona kerentanan gerakan tanah">
        {context?.ground_movement ? (
          <div>
            <p className="font-medium">
              Tingkat: {String(context.ground_movement.unsur ?? '-')}
              {context.ground_movement.zona
                ? ` (zona ${String(context.ground_movement.zona)})`
                : ''}
            </p>
            {context.ground_movement.keterangan ? (
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {String(context.ground_movement.keterangan)}
              </p>
            ) : null}
          </div>
        ) : (
          <span className="text-slate-500">Di luar zona terpetakan</span>
        )}
      </ZoneRow>
      <ZoneRow label="Kawasan rawan gempabumi">
        {context?.earthquake ? (
          <div>
            <p className="font-medium">
              {String(context.earthquake.kelas ?? '-')}
            </p>
            {context.earthquake.namobj ? (
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {String(context.earthquake.namobj)}
              </p>
            ) : null}
          </div>
        ) : (
          <span className="text-slate-500">Di luar zona terpetakan</span>
        )}
      </ZoneRow>
      <ZoneRow label="Zona rawan tsunami">
        {context?.tsunami ? (
          <p className="font-medium">
            Tingkat: {String(context.tsunami.unsur ?? '-')}
            {context.tsunami.wilayah ? ` · ${String(context.tsunami.wilayah)}` : ''}
          </p>
        ) : (
          <span className="text-slate-500">Di luar zona terpetakan</span>
        )}
      </ZoneRow>
    </Card>
  )
}

export default function SpatialReportPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { events, isLoading: eventsLoading, isError: eventsError, error: eventsErrorObject, refetch: refetchEvents } =
    useEvents()

  const mappableEvents = useMemo(
    () => events.filter(hasCoordinates),
    [events],
  )

  const selectedId = searchParams.get('event')
  const selectedEvent =
    (selectedId &&
      mappableEvents.find((event) => String(event.id) === selectedId)) ||
    null

  const [manualLat, setManualLat] = useState('')
  const [manualLng, setManualLng] = useState('')
  const [manualProblem, setManualProblem] = useState(null)
  const [manualPoint, setManualPoint] = useState(null)

  const point = selectedEvent
    ? { lat: selectedEvent.latitude, lng: selectedEvent.longitude }
    : manualPoint

  const {
    context,
    isLoading: contextLoading,
    isError: contextError,
    error: contextErrorObject,
    refetch: refetchContext,
  } = useSpatialContext(point?.lat, point?.lng)

  const coordinateLabel = point
    ? formatCoordinate(point.lat, point.lng)
    : '-'

  const applyManualPoint = () => {
    const lat = Number(manualLat)
    const lng = Number(manualLng)
    const problems = []
    if (!Number.isFinite(lat) || manualLat === '') problems.push('Lintang harus berupa angka.')
    if (!Number.isFinite(lng) || manualLng === '') problems.push('Bujur harus berupa angka.')
    if (problems.length === 0) {
      if (lat < LAT_MIN || lat > LAT_MAX)
        problems.push(`Lintang harus di rentang ${LAT_MIN}..${LAT_MAX}.`)
      if (lng < LNG_MIN || lng > LNG_MAX)
        problems.push(`Bujur harus di rentang ${LNG_MIN}..${LNG_MAX}.`)
    }
    setManualProblem(problems.length > 0 ? problems : null)
    if (problems.length === 0) {
      setSearchParams({}, { replace: true })
      setManualPoint({ lat, lng })
    }
  }

  const selectEvent = (event) => {
    setManualPoint(null)
    setManualProblem(null)
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('event', String(event.id))
        return next
      },
      { replace: true },
    )
  }

  return (
    <Page
      title="Spatial Report"
      subtitle="Konteks geografis resmi di sekitar lokasi kejadian"
    >
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        {/* Panel pemilihan titik */}
        <div className="flex flex-col gap-4">
          <Card className="p-4">
                      <CardHeader
                        title="Pilih Titik"
              description="Gunakan lokasi kejadian atau koordinat manual."
              actions={
                selectedEvent ? (
                  <Badge tone="info">{selectedEvent.domainLabel ?? 'Kejadian'}</Badge>
                ) : manualPoint ? (
                  <Badge tone="neutral">Koordinat manual</Badge>
                ) : null
              }
            />
            {eventsLoading ? (
              <p className="flex items-center gap-2 py-4 text-sm text-slate-300">
                <Spinner /> Memuat daftar kejadian...
              </p>
            ) : eventsError ? (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-rose-300">
                  {eventsErrorObject?.message}
                </p>
                <Button size="sm" variant="secondary" onClick={() => refetchEvents()}>
                  Muat ulang kejadian
                </Button>
              </div>
            ) : mappableEvents.length === 0 ? (
              <p className="py-2 text-xs text-slate-500">
                Belum ada kejadian berkoordinat dari backend; gunakan koordinat
                manual di bawah.
              </p>
            ) : (
              <ul className="max-h-[36vh] overflow-y-auto">
                {mappableEvents.map((event) => (
                  <li key={String(event.id)}>
                    <button
                      type="button"
                      onClick={() => selectEvent(event)}
                      className={`w-full rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                        selectedEvent && String(event.id) === String(selectedEvent.id)
                          ? 'border-accent bg-accent/10 text-slate-100'
                          : 'border-transparent text-slate-300 hover:bg-slate-800/50'
                      }`}
                    >
                      <span className="block truncate font-medium">
                        {event.title ?? `Kejadian ${event.id}`}
                      </span>
                      <span className="block text-slate-500">
                        {formatCoordinate(event.latitude, event.longitude)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-4">
                      <CardHeader
                        title="Koordinat Manual"
              description="Rentang cakupan Indonesia dipakai untuk validasi."
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                id="spatial-lat"
                label="Lintang"
                inputMode="decimal"
                placeholder="-7.542"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
              />
              <Input
                id="spatial-lng"
                label="Bujur"
                inputMode="decimal"
                placeholder="110.446"
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
              />
            </div>
            {manualProblem ? (
              <ul className="mt-3 list-inside list-disc rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-[11.5px] text-amber-200">
                {manualProblem.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            ) : null}
            <Button
              size="sm"
              className="mt-3"
              onClick={applyManualPoint}
            >
              Tampilkan konteks lokasi
            </Button>
          </Card>
        </div>

        {/* Panel hasil */}
        <div className="flex flex-col gap-4">
          {!point ? (
            <EmptyState
              title="Belum ada titik dipilih"
              description="Pilih kejadian berkoordinat di samping, atau masukkan koordinat manual untuk melihat konteks lokasi resmi."
            />
          ) : contextLoading ? (
            <Card className="flex items-center gap-3 py-8">
              <Spinner />
              <span className="text-sm text-slate-300">
                Memuat konteks lokasi dari backend...
              </span>
            </Card>
          ) : contextError ? (
            <ErrorState
              title="Konteks lokasi belum tersedia"
              message={contextErrorObject?.message}
              action={
                <Button size="sm" variant="secondary" onClick={() => refetchContext()}>
                  Coba lagi
                </Button>
              }
            />
          ) : (
            <LocationContextCard
              context={context}
              coordinateLabel={coordinateLabel}
            />
          )}
        </div>
      </div>
    </Page>
  )
}
