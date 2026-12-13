/**
 * Offline Area (Tahap 6) — antarmuka modul offline-first (Orang 4).
 *
 * Semua aksi nyata memanggil src/services/offline.js, yang meneruskan ke
 * window.geotronOffline (kontrak kandidat Orang 4):
 * - listSavedAreas()                 -> daftar area tersimpan.
 * - downloadArea(payload)            -> mulai unduh area (payload bentuk tetap).
 * - removeSavedArea(areaId)          -> hapus area tersimpan.
 * - getLastSyncTime()               -> waktu sinkronisasi terakhir.
 * - getDownloadProgress()           -> opsional; progres unduhan aktif.
 *
 * Selama modul belum tersedia, halaman tetap fungsional sebagai UI tetapi
 * tombol aksi menampilkan alasan mengapa belum bisa dijalankan — bukan
 * pura-pura berhasil ataupun disembunyikan.
 */
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Page from '../components/layout/Page.jsx'
import { Card, CardHeader } from '../components/ui/Card.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import {
  isOfflineModuleAvailable,
  listSavedAreas,
  downloadArea,
  removeSavedArea,
  getLastSyncTime,
  syncSavedAreas,
  getOfflineStatus,
  subscribeOfflineChanges,
} from '../services/offline.js'
import { formatDateTime } from '../utils/format.js'

const BBOX_FIELDS = [
  { key: 'south', label: 'Lintang selatan', placeholder: '-9.5' },
  { key: 'north', label: 'Lintang utara', placeholder: '-8.0' },
  { key: 'west', label: 'Bujur barat', placeholder: '115.0' },
  { key: 'east', label: 'Bujur timur', placeholder: '116.5' },
]

const EMPTY_FORM = { label: '', south: '', north: '', west: '', east: '' }

const REGION_PRESETS = [
  { label: 'Bali & Lombok', south: '-9.5', north: '-8.0', west: '114.4', east: '116.8' },
  { label: 'Jawa Tengah & DIY', south: '-8.3', north: '-6.4', west: '108.5', east: '111.6' },
  { label: 'Jawa Timur', south: '-8.8', north: '-6.7', west: '111.0', east: '114.6' },
  { label: 'Maluku Utara', south: '-1.5', north: '2.8', west: '126.5', east: '129.8' },
  { label: 'Sumatera Barat', south: '-3.5', north: '0.9', west: '98.5', east: '101.9' },
]

function parseNumber(value) {
  if (value === '' || value === null || value === undefined) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function validateForm(form) {
  const south = parseNumber(form.south)
  const north = parseNumber(form.north)
  const west = parseNumber(form.west)
  const east = parseNumber(form.east)
  const problems = []

  for (const [name, value] of [
    ['lintang selatan', south],
    ['lintang utara', north],
    ['bujur barat', west],
    ['bujur timur', east],
  ]) {
    if (value === null) problems.push(`${name} harus berupa angka.`)
  }
  if (south !== null && (south < -90 || south > 90))
    problems.push('Lintang selatan harus di rentang -90..90.')
  if (north !== null && (north < -90 || north > 90))
    problems.push('Lintang utara harus di rentang -90..90.')
  if (west !== null && (west < -180 || west > 180))
    problems.push('Bujur barat harus di rentang -180..180.')
  if (east !== null && (east < -180 || east > 180))
    problems.push('Bujur timur harus di rentang -180..180.')
  if (south !== null && north !== null && south >= north)
    problems.push('Lintang selatan harus lebih kecil dari lintang utara.')
  if (west !== null && east !== null && west >= east)
    problems.push('Bujur barat harus lebih kecil dari bujur timur.')

  return {
    problems,
    payload: {
      label: form.label.trim() || null,
      south,
      north,
      west,
      east,
    },
  }
}

/** Tampilan satu area tersimpan, defensif terhadap bentuk data modul. */
function areaField(area, keys) {
  for (const key of keys) {
    if (area && area[key] !== undefined && area[key] !== null) {
      return area[key]
    }
  }
  return null
}

function areaKey(area, index) {
  return String(
    areaField(area, ['id', 'areaId', 'uuid']) ?? `area-${index}`,
  )
}

function SavedAreaCard({ area, onRemove, removing }) {
  const [expanded, setExpanded] = useState(false)
  const name = areaField(area, ['label', 'name', 'title']) ?? 'Area tanpa nama'
  const savedAt = areaField(area, ['downloadedAt', 'savedAt', 'created_at'])
  const size = areaField(area, ['sizeBytes', 'size'])
  const south = areaField(area, ['south', 'minLat'])
  const north = areaField(area, ['north', 'maxLat'])
  const west = areaField(area, ['west', 'minLon'])
  const east = areaField(area, ['east', 'maxLon'])
  const hasBox = [south, north, west, east].every((v) => v !== null)
  const areaId = areaField(area, ['id', 'areaId', 'uuid'])
  const events = Array.isArray(area?.events) ? area.events : []
  const eventCount = typeof area?.eventCount === 'number' ? area.eventCount : events.length
  const centerProv = area?.centerContext?.provinsi

  return (
    <li className="panel flex flex-col gap-2 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-medium text-slate-100">
              {String(name)}
            </p>
            <Badge tone="info">{eventCount} kejadian</Badge>
            {centerProv ? <Badge tone="neutral">{String(centerProv)}</Badge> : null}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {savedAt ? `Diunduh: ${formatDateTime(savedAt)}` : 'Waktu unduh tidak tersedia'}
            {typeof size === 'number' ? ` · ${Math.max(1, Math.round(size / 1024))} KB` : ''}
          </p>
          {hasBox ? (
            <p className="font-mono text-[11px] text-slate-500">
              bbox: {String(south)}, {String(west)} → {String(north)}, {String(east)}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {events.length > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? 'Tutup' : 'Lihat'}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="danger"
            disabled={!areaId || removing}
            onClick={() => onRemove(areaId)}
          >
            {removing ? 'Menghapus...' : 'Hapus'}
          </Button>
        </div>
      </div>

      {expanded && events.length > 0 ? (
        <ul className="mt-1 max-h-44 space-y-1 overflow-y-auto border-t border-white/[0.06] pt-2">
          {events.map((ev) => (
            <li key={String(ev.id)} className="flex items-center justify-between gap-2 text-xs">
              <Link
                to={`/events/${encodeURIComponent(ev.id)}`}
                className="truncate text-slate-200 hover:text-accent hover:underline"
              >
                {ev.title ?? ev.id}
              </Link>
              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                {ev.event_type ?? '-'}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export default function OfflineAreaPage() {
  const [moduleReady, setModuleReady] = useState(isOfflineModuleAvailable())
  const [areas, setAreas] = useState([])
  const [areasError, setAreasError] = useState(null)
  const [lastSync, setLastSync] = useState(null)
  const [offlineStatus, setOfflineStatus] = useState(null)
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formProblems, setFormProblems] = useState([])
  const [downloadState, setDownloadState] = useState({
    phase: 'idle', // idle | running | done | error
    message: '',
  })
  const [removingId, setRemovingId] = useState(null)

  // Muat data area + status modul. Semua setState dilakukan SETELAH titik
  // await (bukan sinkron dari effect) agar tidak memicu render berantai.
  const refresh = useCallback(async () => {
    await Promise.resolve()
    const ready = isOfflineModuleAvailable()
    const next = { areas: [], error: null, sync: null, status: null }

    if (ready) {
      try {
        next.areas = await listSavedAreas()
      } catch (err) {
        next.error = err.message
      }
      try {
        next.sync = await getLastSyncTime()
      } catch {
        next.sync = null
      }
      try {
        next.status = await getOfflineStatus()
      } catch {
        next.status = null
      }
    }

    setModuleReady(ready)
    setAreas(next.areas)
    setAreasError(next.error)
    setLastSync(next.sync)
    setOfflineStatus(next.status)
  }, [])

  // Muat data saat halaman dibuka dan langgani perubahan status/sinkronisasi.
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0)
    const unsubscribe = subscribeOfflineChanges(() => {
      void refresh()
    })
    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [refresh])

  // Progres unduhan jika modul menyediakannya; selain itu indeterminate
  // (pesan default 'Mengunduh...' diturunkan saat render).
  useEffect(() => {
    if (downloadState.phase !== 'running') return undefined
    const mod = typeof window !== 'undefined' ? window.geotronOffline : null
    if (!mod || typeof mod.getDownloadProgress !== 'function') {
      return undefined
    }
    const timer = window.setInterval(async () => {
      try {
        const progress = await mod.getDownloadProgress()
        if (progress && typeof progress === 'object') {
          setDownloadState((prev) => ({
            ...prev,
            message:
              typeof progress.message === 'string'
                ? progress.message
                : typeof progress.percent === 'number'
                  ? `${Math.round(progress.percent)}%`
                  : '',
          }))
        }
      } catch {
        /* progres bersifat opsional; abaikan kegagalan polling */
      }
    }, 500)
    return () => window.clearInterval(timer)
  }, [downloadState.phase])

  const handleDownload = async () => {
    const { problems, payload } = validateForm(form)
    setFormProblems(problems)
    if (problems.length > 0) return
    if (!moduleReady) {
      setDownloadState({
        phase: 'error',
        message:
          'Penyimpanan offline (IndexedDB) tidak tersedia pada browser ini.',
      })
      return
    }

    setDownloadState({ phase: 'running', message: '' })
    try {
      await downloadArea(payload)
      setDownloadState({
        phase: 'done',
        message: 'Area berhasil diunduh dan tersimpan untuk akses offline.',
      })
      setForm(EMPTY_FORM)
      await refresh()
    } catch (err) {
      setDownloadState({ phase: 'error', message: err.message })
    }
  }

  const handleRemove = async (areaId) => {
    setRemovingId(String(areaId))
    try {
      await removeSavedArea(areaId)
      await refresh()
    } catch (err) {
      setDownloadState({ phase: 'error', message: err.message })
    } finally {
      setRemovingId(null)
    }
  }

  const handleSyncAll = async () => {
    setSyncing(true)
    setSyncMessage(null)
    try {
      const result = await syncSavedAreas({ trigger: 'manual' })
      setSyncMessage(
        result.areasUpdated > 0
          ? `Tersinkronkan: ${result.areasUpdated} area (${result.totalEvents} kejadian).`
          : 'Belum ada area tersimpan untuk disinkronkan.',
      )
      await refresh()
    } catch (err) {
      setSyncMessage(err.message)
    } finally {
      setSyncing(false)
    }
  }

  const updateField = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }))

  const swBadgeTone = offlineStatus?.swState === 'active'
    ? 'success'
    : offlineStatus?.swState === 'unsupported'
      ? 'warning'
      : 'info'
  const swLabel = offlineStatus?.swState === 'active'
    ? 'Service Worker aktif'
    : offlineStatus?.swState === 'unsupported'
      ? 'Service Worker tidak didukung'
      : 'Service Worker siap'

  return (
    <Page
      title="Area Offline"
      subtitle="Unduh area tertentu untuk akses saat koneksi terbatas"
      lastUpdated={lastSync}
      lastUpdatedLabel="Disinkronkan"
      actions={
        <Button
          size="sm"
          variant="secondary"
          disabled={syncing || !offlineStatus?.online || areas.length === 0}
          onClick={() => void handleSyncAll()}
        >
          {syncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
        </Button>
      }
    >
      {/* Ringkasan status offline & Service Worker */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="panel flex items-center justify-between px-3.5 py-2.5 text-xs">
          <span className="text-slate-400">Koneksi</span>
          <Badge tone={offlineStatus?.online === false ? 'warning' : 'success'}>
            {offlineStatus?.online === false ? 'Offline' : 'Online'}
          </Badge>
        </div>
        <div className="panel flex items-center justify-between px-3.5 py-2.5 text-xs">
          <span className="text-slate-400">App Shell</span>
          <Badge tone={swBadgeTone}>{swLabel}</Badge>
        </div>
        <div className="panel flex items-center justify-between px-3.5 py-2.5 text-xs">
          <span className="text-slate-400">Data Tersimpan</span>
          <span className="font-mono font-semibold text-slate-100">
            {offlineStatus?.areaCount ?? areas.length} area · {offlineStatus?.eventCount ?? 0} kejadian
          </span>
        </div>
        <div className="panel flex items-center justify-between px-3.5 py-2.5 text-xs">
          <span className="text-slate-400">Ukuran Cache</span>
          <span className="font-mono font-semibold text-accent">
            {offlineStatus?.totalSizeBytes
              ? `${Math.max(1, Math.round(offlineStatus.totalSizeBytes / 1024))} KB`
              : '0 KB'}
          </span>
        </div>
      </div>

      {syncMessage ? (
        <p className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs text-slate-200">
          {syncMessage}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Download Area */}
        <Card className="p-4">
                  <CardHeader
                    title="Download Area"
            description="Pilih bounding box wilayah yang ingin disiapkan untuk akses offline."
            actions={
              <Badge tone={moduleReady ? 'success' : 'warning'}>
                {moduleReady ? 'IndexedDB aktif' : 'Offline tidak didukung'}
              </Badge>
            }
          />

          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] uppercase tracking-wider text-slate-500">Preset cepat:</span>
            {REGION_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setForm(preset)
                  setFormProblems([])
                }}
                className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-slate-300 transition hover:border-accent/50 hover:text-accent"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3">
            <Input
              id="area-label"
              label="Nama area (opsional)"
              placeholder="Contoh: Bali Selatan"
              value={form.label}
              onChange={updateField('label')}
            />
            <div className="grid grid-cols-2 gap-3">
              {BBOX_FIELDS.map((field) => (
                <Input
                  key={field.key}
                  id={`area-${field.key}`}
                  label={field.label}
                  placeholder={field.placeholder}
                  inputMode="decimal"
                  value={form[field.key]}
                  onChange={updateField(field.key)}
                />
              ))}
            </div>

            {formProblems.length > 0 ? (
              <ul className="list-inside list-disc rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-[11.5px] text-amber-200">
                {formProblems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            ) : null}

            <Button onClick={handleDownload} disabled={downloadState.phase === 'running'}>
              {downloadState.phase === 'running' ? 'Mengunduh...' : 'Download Area'}
            </Button>

            {downloadState.phase === 'running' ? (
              <p className="flex items-center gap-2 text-[11.5px] text-slate-300">
                <Spinner />
                {downloadState.message || 'Mengunduh...'}
              </p>
            ) : null}
            {downloadState.phase === 'done' ? (
              <p className="text-[11.5px] text-emerald-300">{downloadState.message}</p>
            ) : null}
            {downloadState.phase === 'error' ? (
              <p className="text-[11.5px] text-rose-300">{downloadState.message}</p>
            ) : null}

            <p className="text-[11px] leading-relaxed text-slate-500">
              Data kejadian di dalam bounding box dan konteks wilayah pusat disimpan
              lokal di IndexedDB agar Dashboard, Daftar Kejadian, dan Peta tetap dapat
              dibuka saat backend tidak terjangkau.
            </p>
          </div>
        </Card>

        {/* Daftar area tersimpan */}
        <Card className="p-4">
                  <CardHeader
                    title="Area Tersimpan"
            description="Wilayah yang sudah siap dibuka tanpa koneksi."
            actions={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void refresh()}
              >
                Muat ulang
              </Button>
            }
          />

          {!moduleReady ? (
            <EmptyState
              title="Penyimpanan offline tidak tersedia"
              description="Browser ini tidak mendukung penyimpanan IndexedDB untuk fitur Area Offline."
            />
          ) : areasError ? (
            <p className="text-[11.5px] text-rose-300">{areasError}</p>
          ) : areas.length === 0 ? (
            <EmptyState
              title="Belum ada area tersimpan"
              description="Unduh area pertama Anda dari form Download Area di samping."
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {areas.map((area, index) => (
                <SavedAreaCard
                  key={areaKey(area, index)}
                  area={area}
                  onRemove={handleRemove}
                  removing={removingId !== null && String(areaField(area, ['id', 'areaId', 'uuid'])) === removingId}
                />
              ))}
            </ul>
          )}

          <p className="mt-3 border-t border-white/[0.06] pt-3 text-[10.5px] text-slate-500">
            Sinkronisasi terakhir:{' '}
            <span className="text-slate-300">
              {lastSync ? formatDateTime(lastSync) : 'belum tersedia'}
            </span>
          </p>
        </Card>
      </div>
    </Page>
  )
}
