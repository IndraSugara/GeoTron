import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Page from '../components/layout/Page.jsx'
import Button from '../components/ui/Button.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import MapPanel from '../components/map/MapPanel.jsx'
import useWrapped from '../hooks/useWrapped.js'
import { downloadRecapPng } from '../components/wrapped/RecapExport.js'
import {
  StoryDidYouKnow,
  StoryEarthquake,
  StoryGeography,
  StoryGroundMovement,
  StoryOverview,
  StoryRecap,
  StoryTimeline,
  StoryTopCategory,
  StoryVolcano,
} from '../components/wrapped/WrappedStories.jsx'

const CURRENT_YEAR = new Date().getFullYear()

const STORIES = [
  { id: 'overview', code: '01', title: 'Ikhtisar Nasional', glow: 'from-cyan-500/20 via-sky-500/10 to-transparent' },
  { id: 'top-category', code: '02', title: 'Kategori Terbanyak', glow: 'from-rose-500/20 via-orange-500/10 to-transparent' },
  { id: 'geography', code: '03', title: 'Sorotan Geografis', glow: 'from-emerald-500/20 via-teal-500/10 to-transparent' },
  { id: 'timeline', code: '04', title: 'Linimasa Catatan', glow: 'from-sky-500/20 via-cyan-500/10 to-transparent' },
  { id: 'earthquake', code: '05', title: 'Fakta Gempa Bumi', glow: 'from-amber-500/20 via-yellow-500/10 to-transparent' },
  { id: 'volcano', code: '06', title: 'Sorotan Gunung Api', glow: 'from-rose-500/20 via-red-500/10 to-transparent' },
  { id: 'ground-movement', code: '07', title: 'Gerakan Tanah', glow: 'from-emerald-500/20 via-green-500/10 to-transparent' },
  { id: 'insights', code: '08', title: 'Tahukah Kamu?', glow: 'from-violet-500/20 via-fuchsia-500/10 to-transparent' },
  { id: 'recap', code: '09', title: 'Kilas Balik', glow: 'from-cyan-500/25 via-teal-500/10 to-transparent' },
]

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'Semua Kategori' },
  { value: 'earthquake', label: 'Gempa Bumi' },
  { value: 'eruption', label: 'Letusan (VEN)' },
  { value: 'ground_movement', label: 'Gerakan Tanah' },
  { value: 'vona', label: 'VONA' },
  { value: 'press_release', label: 'Laporan Khusus' },
]

export default function WrappedPage() {
  const navigate = useNavigate()
  const [year, setYear] = useState('all')
  const [category, setCategory] = useState('all')
  const [volcano, setVolcano] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [refreshNonce, setRefreshNonce] = useState(0)

  const [inStoryMode, setInStoryMode] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [globeOpen, setGlobeOpen] = useState(false)
  const [globeFocus, setGlobeFocus] = useState(null)
  const [comparisonLine, setComparisonLine] = useState(null)
  const [selectedMapEventId, setSelectedMapEventId] = useState(null)

  const touchStartX = useRef(null)

  const filters = useMemo(() => {
    const f = { year, category }
    if (volcano) f.volcano = volcano
    if (startDate) f.start_date = startDate
    if (endDate) f.end_date = endDate
    if (refreshNonce > 0) f.refresh = '1'
    return f
  }, [year, category, volcano, startDate, endDate, refreshNonce])

  const { data, isLoading, isFetching, isError, error, refetch } = useWrapped(filters)

  const yearOptions = useMemo(() => {
    const years = new Set(data?.meta?.available_years ?? [])
    years.add(CURRENT_YEAR)
    return [...years].sort((a, b) => b - a)
  }, [data?.meta?.available_years])

  const unavailableSources = useMemo(() => {
    const statusMap = data?.meta?.source_status ?? {}
    return Object.entries(statusMap)
      .filter(([, meta]) => meta?.status === 'unavailable')
      .map(([key, meta]) => ({ key, source: meta.source, message: meta.error?.message }))
  }, [data?.meta?.source_status])

  const goNext = useCallback(() => {
    setActiveIndex((idx) => Math.min(STORIES.length - 1, idx + 1))
  }, [])

  const goPrev = useCallback(() => {
    setActiveIndex((idx) => Math.max(0, idx - 1))
  }, [])

  const handleFocusGlobe = useCallback((target) => {
    if (!target) return
    setGlobeOpen(true)
    setComparisonLine(target.comparisonLine ?? null)
    setGlobeFocus({
      id: target.id ?? 'wrapped-focus',
      latitude: target.latitude,
      longitude: target.longitude,
      altitude: target.altitude ?? 100_000,
      label: target.label ?? 'Lokasi Terpilih',
      nonce: Date.now(),
    })
  }, [])

  const handleSelectMapEvent = useCallback(
    (event) => {
      if (!event?.id) return
      setSelectedMapEventId(String(event.id))
      setGlobeFocus({
        id: String(event.id),
        latitude: event.latitude,
        longitude: event.longitude,
        altitude: 90_000,
        label: event.title ?? 'Kejadian',
        nonce: Date.now(),
      })
    },
    [],
  )

  useEffect(() => {
    if (!inStoryMode) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event) => {
      const tag = event.target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        goNext()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goPrev()
      } else if (event.key === 'Escape') {
        if (globeOpen) setGlobeOpen(false)
        else setInStoryMode(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [inStoryMode, globeOpen, goNext, goPrev])

  const currentStory = STORIES[activeIndex] ?? STORIES[0]

  const renderStoryBody = () => {
    if (!data) return null
    switch (currentStory.id) {
      case 'overview':
        return <StoryOverview data={data} meta={data.meta} />
      case 'top-category':
        return <StoryTopCategory data={data} meta={data.meta} />
      case 'geography':
        return <StoryGeography data={data} meta={data.meta} onFocusGlobe={handleFocusGlobe} />
      case 'timeline':
        return <StoryTimeline data={data} meta={data.meta} />
      case 'earthquake':
        return <StoryEarthquake data={data} meta={data.meta} onFocusGlobe={handleFocusGlobe} />
      case 'volcano':
        return <StoryVolcano data={data} meta={data.meta} onFocusGlobe={handleFocusGlobe} />
      case 'ground-movement':
        return <StoryGroundMovement data={data} meta={data.meta} onFocusGlobe={handleFocusGlobe} />
      case 'insights':
        return <StoryDidYouKnow data={data} meta={data.meta} onFocusGlobe={handleFocusGlobe} />
      case 'recap':
        return (
          <StoryRecap
            data={data}
            meta={data.meta}
            onDownloadPng={() => downloadRecapPng(data.recap, data.meta)}
            onPrintPdf={() => window.print()}
            onSelectMapEvent={(ev) => navigate(`/map?event=${encodeURIComponent(ev.id)}`)}
          />
        )
      default:
        return null
    }
  }

  /* --------------------------- Intro Screen --------------------------- */
  if (!inStoryMode) {
    return (
      <Page
        title="GeoFact"
        subtitle="Data storytelling interaktif dari catatan resmi MAGMA Indonesia Open API v2"
        actions={
          <Link to="/map">
            <Button size="sm" variant="secondary">
              Jelajahi Data di Peta 3D
            </Button>
          </Link>
        }
      >
        <div className="space-y-5">
          {/* Hero Intro */}
          <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#061526] via-[#07101d] to-[#040912] p-6 shadow-panel md:p-10">
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/15 blur-[90px]" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-12 h-72 w-72 rounded-full bg-rose-500/10 blur-[100px]" />

            <div className="relative grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
              <div className="space-y-4">
                <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
                  MAGMA Open API v2 · 9 Story Interaktif
                </span>
                <h2 className="text-3xl font-extrabold tracking-tight text-white md:text-5xl">
                  Kilas Fakta{' '}
                  <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-emerald-300 bg-clip-text text-transparent">
                    GeoFact
                  </span>
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-slate-300">
                  Ubah catatan gempa bumi, aktivitas gunung api (VAR/VEN/VONA), tanggapan gerakan tanah, dan rilis resmi PVMBG menjadi cerita data interaktif — lengkap dengan integrasi Globe 3D GeoTron.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={isLoading || isError || !data}
                    onClick={() => {
                      setActiveIndex(0)
                      setInStoryMode(true)
                    }}
                    className="inline-flex items-center gap-2 rounded-2xl bg-accent px-6 py-3 text-sm font-bold text-slate-950 shadow-glow-md transition hover:bg-accent-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span>{isLoading ? 'Memuat dataset MAGMA...' : 'Mulai GeoFact'}</span>
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m0 0-5-5m5 5-5 5" />
                    </svg>
                  </button>

                  <Link
                    to="/events"
                    className="rounded-2xl border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
                  >
                    Lihat Daftar Kejadian
                  </Link>
                </div>
              </div>

              {/* Filter Periode & Kategori */}
              <div className="rounded-2xl border border-white/10 bg-[#050e18]/80 p-5 backdrop-blur-xl">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Pilih Periode & Filter Data
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs">
                    <span className="mb-1 block text-slate-400">Tahun</span>
                    <select
                      value={year}
                      onChange={(e) => {
                        setYear(e.target.value)
                        setStartDate('')
                        setEndDate('')
                      }}
                      className="h-9 w-full rounded-xl border border-white/10 bg-surface-deep px-3 text-xs text-slate-100 focus:border-accent focus:outline-none"
                    >
                      <option value="all">Semua periode tersedia</option>
                      {yearOptions.map((y) => (
                        <option key={y} value={String(y)}>{y}</option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block text-slate-400">Kategori</span>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="h-9 w-full rounded-xl border border-white/10 bg-surface-deep px-3 text-xs text-slate-100 focus:border-accent focus:outline-none"
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block text-slate-400">Tanggal Mulai (opsional)</span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="h-9 w-full rounded-xl border border-white/10 bg-surface-deep px-3 text-xs text-slate-100 focus:border-accent focus:outline-none"
                    />
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block text-slate-400">Tanggal Akhir (opsional)</span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="h-9 w-full rounded-xl border border-white/10 bg-surface-deep px-3 text-xs text-slate-100 focus:border-accent focus:outline-none"
                    />
                  </label>

                  <label className="block text-xs sm:col-span-2">
                    <span className="mb-1 block text-slate-400">Filter Gunung Api (opsional)</span>
                    <select
                      value={volcano}
                      onChange={(e) => setVolcano(e.target.value)}
                      className="h-9 w-full rounded-xl border border-white/10 bg-surface-deep px-3 text-xs text-slate-100 focus:border-accent focus:outline-none"
                    >
                      <option value="">Semua gunung api</option>
                      {(data?.meta?.volcano_options ?? []).map((v) => (
                        <option key={v.code} value={v.code}>
                          {v.name} ({v.code}){v.province ? ` — ${v.province}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-slate-400">
                  <span>
                    {isFetching ? 'Menyinkronkan...' : data ? `${data.overview.total_records_retrieved.toLocaleString('id-ID')} catatan siap diceritakan` : 'Menyiapkan data'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRefreshNonce((n) => n + 1)}
                    className="font-semibold text-accent hover:underline"
                  >
                    Segarkan cache
                  </button>
                </div>
              </div>
            </div>
          </section>

          {isError ? (
            <ErrorState
              title="Gagal memuat data GeoFact"
              message={error?.message}
              action={
                <Button size="sm" variant="secondary" onClick={() => refetch()}>
                  Coba lagi
                </Button>
              }
            />
          ) : isLoading ? (
            <div className="panel flex items-center justify-center gap-3 py-12">
              <Spinner />
              <span className="text-sm text-slate-300">Mengumpulkan dan menormalisasi data MAGMA Indonesia...</span>
            </div>
          ) : data ? (
            <>
              {unavailableSources.length > 0 ? (
                <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-xs text-amber-100">
                  <p className="font-semibold">Sebagian endpoint MAGMA sedang tidak tersedia:</p>
                  <p className="mt-1 text-amber-200/80">
                    {unavailableSources.map((s) => s.source).join(', ')}. Story lain tetap ditampilkan dari sumber yang berhasil dimuat.
                  </p>
                </div>
              ) : null}

              {/* Pratinjau daftar 9 chapter */}
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {STORIES.map((story, idx) => (
                  <button
                    key={story.id}
                    type="button"
                    onClick={() => {
                      setActiveIndex(idx)
                      setInStoryMode(true)
                    }}
                    className="group rounded-2xl border border-white/[0.08] bg-surface-raised p-4 text-left transition hover:border-accent/50 hover:bg-surface-overlay"
                  >
                    <p className="font-mono text-xs font-bold text-accent">STORY {story.code}</p>
                    <p className="mt-1 text-sm font-semibold text-white group-hover:text-accent">{story.title}</p>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </Page>
    )
  }

  /* ---------------- Full-Screen Story Presentation Mode ---------------- */
  return (
    <div
      className="fixed inset-0 z-[55] flex flex-col overflow-hidden bg-[#030811] text-slate-100"
      onTouchStart={(e) => {
        touchStartX.current = e.touches?.[0]?.clientX ?? null
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return
        const dx = (e.changedTouches?.[0]?.clientX ?? 0) - touchStartX.current
        touchStartX.current = null
        if (Math.abs(dx) > 55) {
          if (dx < 0) goNext()
          else goPrev()
        }
      }}
    >
      {/* Cahaya latar dinamis sesuai slide */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${currentStory.glow} transition-all duration-700`}
      />

      {/* Bar progres cerita GeoFact */}
      <header className="no-print relative z-20 border-b border-white/10 bg-[#040c16]/85 px-4 py-3 backdrop-blur-xl md:px-6">
        <div className="mx-auto max-w-[1360px] space-y-3">
          <div className="grid grid-cols-9 gap-1.5" role="tablist" aria-label="Progres cerita GeoFact">
            {STORIES.map((story, idx) => {
              const passed = idx < activeIndex
              const current = idx === activeIndex
              return (
                <button
                  key={story.id}
                  type="button"
                  role="tab"
                  aria-selected={current}
                  aria-label={`Story ${story.code}: ${story.title}`}
                  onClick={() => setActiveIndex(idx)}
                  className="group py-1 focus:outline-none"
                >
                  <span
                    className={`block h-1.5 w-full rounded-full transition-all ${
                      current
                        ? 'bg-accent shadow-glow-sm'
                        : passed
                          ? 'bg-accent/55'
                          : 'bg-white/15 group-hover:bg-white/30'
                    }`}
                  />
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-accent">
                {currentStory.code} / 09
              </span>
              <span className="text-xs font-semibold text-white">{currentStory.title}</span>
              <span className="hidden text-xs text-slate-400 sm:inline">
                · {data?.meta?.period?.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter tahun"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="h-8 rounded-lg border border-white/10 bg-surface-deep px-2.5 text-[11px] text-slate-200 focus:border-accent focus:outline-none"
              >
                <option value="all">Semua Tahun</option>
                {yearOptions.map((y) => (
                  <option key={y} value={String(y)}>{y}</option>
                ))}
              </select>

              <select
                aria-label="Filter kategori"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-8 rounded-lg border border-white/10 bg-surface-deep px-2.5 text-[11px] text-slate-200 focus:border-accent focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setGlobeOpen((prev) => !prev)}
                className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition ${
                  globeOpen
                    ? 'border-accent bg-accent text-slate-950'
                    : 'border-white/15 bg-white/[0.05] text-slate-200 hover:border-accent/50 hover:text-accent'
                }`}
              >
                {globeOpen ? 'Tutup Globe 3D' : 'Globe 3D'}
              </button>

              <button
                type="button"
                onClick={() => setInStoryMode(false)}
                className="rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                Keluar (Esc)
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Konten Story + Panel Globe 3D Opsional */}
      <main className="relative z-10 flex-1 overflow-y-auto px-4 py-6 md:px-8">
        <div
          className={`mx-auto grid max-w-[1360px] gap-6 ${
            globeOpen ? 'lg:grid-cols-[1.15fr_0.85fr]' : 'max-w-[980px]'
          }`}
        >
          <div className="min-w-0">
            {isFetching && !data ? (
              <div className="flex items-center justify-center gap-3 py-20">
                <Spinner />
                <span className="text-sm text-slate-300">Memuat cerita...</span>
              </div>
            ) : (
              renderStoryBody()
            )}
          </div>

          {globeOpen ? (
            <aside className="no-print flex flex-col gap-3 lg:sticky lg:top-0 lg:h-[calc(100vh-185px)]">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-white">Integrasi Globe 3D GeoTron</p>
                  <p className="truncate text-[11px] text-slate-400">
                    {globeFocus?.label ?? 'Menampilkan distribusi koordinat dataset'}
                  </p>
                </div>
                <Link
                  to={selectedMapEventId ? `/map?event=${encodeURIComponent(selectedMapEventId)}` : '/map'}
                  className="shrink-0 rounded-lg border border-accent/40 bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent hover:bg-accent/25"
                >
                  Buka Peta Penuh →
                </Link>
              </div>
              <div className="min-h-[340px] flex-1 overflow-hidden rounded-2xl border border-white/10">
                <MapPanel
                  events={data?.geography?.map_points ?? []}
                  selectedEventId={selectedMapEventId}
                  onSelectEvent={handleSelectMapEvent}
                  focusEvent={globeFocus}
                  comparisonLine={comparisonLine}
                  height="100%"
                />
              </div>
            </aside>
          ) : null}
        </div>
      </main>

      {/* Navigasi Bawah Prev / Next */}
      <footer className="no-print relative z-20 border-t border-white/10 bg-[#040c16]/90 px-4 py-3 backdrop-blur-xl md:px-6">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={goPrev}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
          >
            ← Sebelumnya
          </button>

          <p className="hidden text-[11px] text-slate-400 sm:block">
            Gunakan tombol panah <kbd className="rounded border border-white/15 px-1.5 py-0.5 font-mono text-[10px]">←</kbd>{' '}
            <kbd className="rounded border border-white/15 px-1.5 py-0.5 font-mono text-[10px]">→</kbd> untuk berpindah cerita
          </p>

          {activeIndex < STORIES.length - 1 ? (
            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-accent-300"
            >
              Berikutnya →
            </button>
          ) : (
            <Link
              to="/map"
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-accent-300"
            >
              Jelajahi Data →
            </Link>
          )}
        </div>
      </footer>
    </div>
  )
}
