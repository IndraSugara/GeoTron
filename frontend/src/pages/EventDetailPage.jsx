/**
 * Detail Kejadian.
 *
 * Data: GET /events/{id} lewat backend. Bagian atas merender field resmi yang
 * dikenal (judul, waktu, koordinat, magnitudo/kedalaman untuk gempa, gunung
 * api & tingkat aktivitas untuk letusan, foto resmi, dan teks
 * deskripsi/rekomendasi sebagai teks polos — bukan HTML mentah).
 * Sisa field respons tampil di tabel 'Field respons lain' apa adanya.
 */
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Page from '../components/layout/Page.jsx'
import { Card, CardHeader } from '../components/ui/Card.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import useEventDetail from '../hooks/useEventDetail.js'
import { hasCoordinates } from '../services/events.js'
import { formatDateTime, formatCoordinate, stripHtml } from '../utils/format.js'

/** Field backend + MAGMA yang sudah dirender eksplisit; sisanya tabel mentah. */
const KNOWN_KEYS = new Set([
  'id',
  'uuid',
  'judul',
  'title',
  'domain',
  'category',
  'type',
  'event_type',
  'nama_gunung_api',
  'code_ga',
  'gunung_api',
  'latitude',
  'lat',
  'longitude',
  'lng',
  'lon',
  'iso_datetime',
  'local_datetime',
  'local_date',
  'local_time',
  'issued_utc',
  'issued',
  'date',
  'time_zone',
  'zone',
  'updated_at',
  'updatedAt',
  'source_updated_at',
  'fetched_at',
  'magnitude',
  'kedalaman',
  'lokasi',
  'location',
  'kota_terdekat',
  'tingkat_aktivitas',
  'official_status',
  'source',
  'source_url',
  'description',
  'foto',
  'thumbnail',
  'deskripsi',
  'rekomendasi',
  'url',
  'detail_url',
  'share',
  'source_data',
  'success',
])

const DOMAIN_TONE = {
  eruption: 'eruption',
  earthquake: 'quake',
  ground_movement: 'landslide',
}

function InfoTile({ label, value, icon }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[9.5px] uppercase tracking-[0.14em] text-slate-500">
        {icon ? <span className="text-slate-600">{icon}</span> : null}
        {label}
      </p>
      <p className="mt-1 text-[12px] font-medium text-slate-100">{value}</p>
    </div>
  )
}

function rawValueToString(value) {
  if (value === null || value === undefined) return '-'
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  try {
    const json = JSON.stringify(value)
    return json && json.length > 160 ? `${json.slice(0, 160)}...` : json
  } catch {
    return '[objek]'
  }
}

function RawFieldsTable({ raw }) {
  const entries = Object.entries(raw ?? {}).filter(([key]) => !KNOWN_KEYS.has(key))
  if (entries.length === 0) return null

  return (
    <Card className="p-4">
      <CardHeader
        title="Field respons lain"
        description="Ditampilkan apa adanya dari respons backend untuk transparansi."
      />
      <dl className="divide-y divide-white/[0.05]">
        {entries.map(([key, value]) => (
          <div key={key} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-baseline sm:gap-4">
            <dt className="w-44 shrink-0 text-[10px] uppercase tracking-wide text-slate-500">
              {key}
            </dt>
            <dd className="min-w-0 break-words font-mono text-[11px] text-slate-300">
              {rawValueToString(value)}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function LongText({ label, html, description }) {
  const text = stripHtml(html)
  if (!text) return null
  return (
    <Card className="p-4">
      <CardHeader title={label} description={description} />
      <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-slate-300">{text}</p>
    </Card>
  )
}

export default function EventDetailPage() {
  const { eventId } = useParams()
  const { event, isLoading, isError, error, refetch } = useEventDetail(eventId)
  const [imageFailed, setImageFailed] = useState(false)

  if (!eventId) {
    return (
      <Page title="Detail Kejadian" subtitle="Informasi resmi dari sumbernya">
        <EmptyState
          title="ID kejadian tidak tersedia"
          description="Buka detail dari daftar kejadian atau dari peta."
        />
      </Page>
    )
  }

  if (isLoading) {
    return (
      <Page title="Detail Kejadian" subtitle={`ID ${eventId}`}>
        <div className="flex items-center gap-3 rounded-card border border-white/[0.07] bg-surface-raised px-4 py-8">
          <Spinner />
          <span className="text-[12px] text-slate-300">Memuat detail kejadian dari backend...</span>
        </div>
      </Page>
    )
  }

  if (isError) {
    return (
      <Page title="Detail Kejadian" subtitle={`ID ${eventId}`}>
        <ErrorState
          title="Detail kejadian belum tersedia"
          message={error?.message}
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => refetch()}>
                Coba lagi
              </Button>
              <Link to="/events">
                <Button size="sm" variant="ghost">
                  Kembali ke daftar
                </Button>
              </Link>
            </div>
          }
        />
      </Page>
    )
  }

  if (!event) {
    return (
      <Page title="Detail Kejadian" subtitle={`ID ${eventId}`}>
        <EmptyState
          title="Detail tidak dapat dibaca"
          description="Respons backend tidak berisi objek kejadian yang dikenali."
          action={
            <Link to="/events">
              <Button size="sm" variant="secondary">
                Kembali ke daftar
              </Button>
            </Link>
          }
        />
      </Page>
    )
  }

  const showPhoto = Boolean(event.photoUrl) && !imageFailed

  return (
    <Page
      title="Detail Kejadian"
      subtitle={event.title ?? `Kejadian ${String(event.id)}`}
      lastUpdated={event.updatedAt ?? event.fetchedAt}
      lastUpdatedLabel={event.updatedAt ? 'Diperbarui' : 'Diambil'}
      actions={
        <Link to="/events">
          <Button size="sm" variant="ghost">
            ← Daftar
          </Button>
        </Link>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-4">
          {/* Kartu utama */}
          <Card className="overflow-hidden">
            <div className="relative h-40 w-full overflow-hidden bg-gradient-to-br from-slate-800 via-slate-900 to-black">
              {showPhoto ? (
                <img
                  src={event.photoUrl}
                  alt={`Citra resmi ${event.title ?? 'kejadian'}`}
                  className="h-full w-full object-cover"
                  onError={() => setImageFailed(true)}
                />
              ) : (
                <div className="absolute inset-0">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_15%,rgba(34,211,238,0.22),transparent_55%)]" />
                  <svg viewBox="0 0 640 160" className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0 160 140 62l72 62 58-84 92 96 54-42 120 66Z" fill="#0f2536" />
                    <path d="M0 160 150 96l70 46 66-58 84 66 60-26 110 36Z" fill="#143247" />
                  </svg>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-surface-raised via-surface-raised/70 to-transparent" />
              <div className="absolute inset-x-4 bottom-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {event.domainLabel ? (
                    <Badge tone={DOMAIN_TONE[event.domain] ?? 'info'}>{event.domainLabel}</Badge>
                  ) : (
                    <Badge tone="neutral">Tanpa kategori</Badge>
                  )}
                  {event.officialStatus ?? event.activityLevel ? (
                    <Badge tone="warning">{event.officialStatus ?? event.activityLevel}</Badge>
                  ) : null}
                </div>
                <h2 className="mt-1.5 text-lg font-semibold leading-tight text-white">
                  {event.title ?? `Kejadian ${String(event.id)}`}
                </h2>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-300">
                  <svg viewBox="0 0 24 24" className="h-3 w-3 text-accent" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
                    <circle cx="12" cy="10" r="2.2" />
                  </svg>
                  {event.lokasi ?? 'Lokasi tidak tercantum'}
                </p>
              </div>
            </div>

            <div className="grid gap-2.5 p-4 sm:grid-cols-2 xl:grid-cols-3">
              <InfoTile label="Waktu kejadian" value={formatDateTime(event.occurredAt)} />
              <InfoTile
                label="Pembaruan sumber"
                value={event.updatedAt ? formatDateTime(event.updatedAt) : '-'}
              />
              <InfoTile
                label="Status resmi"
                value={event.officialStatus ?? event.activityLevel ?? '-'}
              />
              {event.volcanoName ? (
                <InfoTile label="Gunung api" value={event.volcanoName} />
              ) : null}
              {event.magnitude !== null && event.magnitude !== undefined ? (
                <InfoTile label="Magnitudo" value={`${event.magnitude} SR`} />
              ) : null}
              {event.kedalaman !== null && event.kedalaman !== undefined ? (
                <InfoTile label="Kedalaman" value={`${event.kedalaman} km`} />
              ) : null}
              <InfoTile
                label="Koordinat"
                value={hasCoordinates(event) ? formatCoordinate(event.latitude, event.longitude) : '-'}
              />
              <InfoTile label="Sumber data" value="MAGMA Indonesia (PVMBG)" />
            </div>
          </Card>

          <LongText
            label="Deskripsi kejadian"
            description="Teks resmi, ditampilkan sebagai teks polos."
            html={event.raw?.deskripsi ?? event.description}
          />
          <LongText
            label="Rekomendasi resmi"
            description="Teks resmi, ditampilkan sebagai teks polos."
            html={event.raw?.rekomendasi}
          />

          <RawFieldsTable raw={event.raw} />
        </div>

        {/* Sidebar aksi */}
        <aside className="flex flex-col gap-4">
          <Card className="p-4">
            <p className="eyebrow">Tindakan</p>
            <div className="mt-3 flex flex-col gap-2">
              <Link to={`/map?event=${encodeURIComponent(event.id)}`} className="block">
                <Button size="sm" className="w-full">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
                  </svg>
                  Lihat di Peta 3D
                </Button>
              </Link>
              {hasCoordinates(event) ? (
                <Link to={`/spatial?event=${encodeURIComponent(event.id)}`} className="block">
                  <Button size="sm" variant="secondary" className="w-full">
                    Konteks lokasi
                  </Button>
                </Link>
              ) : null}
              {event.sourceUrl ? (
                <a href={event.sourceUrl} target="_blank" rel="noreferrer" className="block">
                  <Button size="sm" variant="secondary" className="w-full">
                    Sumber resmi (MAGMA)
                  </Button>
                </a>
              ) : null}
            </div>
          </Card>

          <Card className="p-4">
            <p className="eyebrow">Tentang data ini</p>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              GeoTron menampilkan informasi resmi PVMBG tanpa menambah interpretasi baru.
              Nilai yang tidak tersedia ditampilkan sebagai “-”, bukan diisi perkiraan.
            </p>
            <dl className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-3 text-[10.5px]">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">ID kejadian</dt>
                <dd className="truncate font-mono text-slate-300" title={String(event.id)}>
                  {String(event.id).slice(0, 18)}…
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Diambil backend</dt>
                <dd className="text-slate-300">{formatDateTime(event.fetchedAt)}</dd>
              </div>
            </dl>
          </Card>
        </aside>
      </div>
    </Page>
  )
}
