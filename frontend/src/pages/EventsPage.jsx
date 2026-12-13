/**
 * Event Explorer.
 *
 * Data: cache React Query ['events'] yang sama dengan dashboard.
 * Pencarian, filter kategori, dan sorting berjalan di sisi klien atas
 * data yang sudah termuat. Kata kunci awal dapat dikirim lewat ?q= dari
 * pencarian global di header.
 *
 * Kategori filter diturunkan dari nilai yang benar-benar muncul di
 * data respons, bukan daftar kategori buatan frontend.
 */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Page from '../components/layout/Page.jsx'
import Button from '../components/ui/Button.jsx'
import Input from '../components/ui/Input.jsx'
import Spinner from '../components/ui/Spinner.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import EventCard from '../components/events/EventCard.jsx'
import useEvents from '../hooks/useEvents.js'

const SORT_OPTIONS = [
  { value: 'newest', label: 'Terbaru dulu' },
  { value: 'oldest', label: 'Terlama dulu' },
  { value: 'default', label: 'Urutan respons' },
]

function matchesTerm(event, term) {
  if (!term) return true
  const haystack = [event.title, event.category, event.lokasi, String(event.id)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return haystack.includes(term.toLowerCase())
}

function sortList(list, mode) {
  const timeOf = (event) => (event.occurredAt ? new Date(event.occurredAt).getTime() : null)
  const anyTime = list.some((event) => timeOf(event) !== null)
  if (!anyTime || mode === 'default') return list

  const missing = Number.NEGATIVE_INFINITY
  return [...list].sort((a, b) => {
    const ta = timeOf(a) ?? missing
    const tb = timeOf(b) ?? missing
    return mode === 'oldest' ? ta - tb : tb - ta
  })
}

export default function EventsPage() {
  const { events, isLoading, isError, error, refetch, dataUpdatedAt } = useEvents()
  const [searchParams] = useSearchParams()
  const initialTerm = searchParams.get('q') ?? ''

  const [term, setTerm] = useState(initialTerm)
  const [category, setCategory] = useState('all')
  const [sortMode, setSortMode] = useState('newest')

  useEffect(() => {
    setTerm(initialTerm)
  }, [initialTerm])

  // Kategori hanya dari data nyata yang termuat.
  const categories = useMemo(() => {
    const unique = new Set(
      events.map((event) => event.domain).filter((value) => value != null),
    )
    return [...unique].sort((a, b) => String(a).localeCompare(String(b)))
  }, [events])

  const categoryLabel = (value) => {
    const found = events.find((event) => event.domain === value)
    return found?.domainLabel ?? String(value)
  }

  const filtered = useMemo(() => {
    const result = events.filter(
      (event) =>
        matchesTerm(event, term) && (category === 'all' || event.domain === category),
    )
    return sortList(result, sortMode)
  }, [events, term, category, sortMode])

  const resetFilters = () => {
    setTerm('')
    setCategory('all')
    setSortMode('newest')
  }

  const hasActiveFilter = term !== '' || category !== 'all' || sortMode !== 'newest'

  return (
    <Page
      title="Daftar Kejadian"
      subtitle="Telusuri kejadian geologi dari MAGMA Indonesia"
      lastUpdated={isLoading ? null : dataUpdatedAt}
      lastUpdatedLabel="Diambil"
      actions={
        <span className="hidden items-center gap-1.5 rounded-pill border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-slate-400 sm:flex">
          <span className="font-semibold text-slate-200">{filtered.length}</span> dari {events.length}
        </span>
      }
    >
      {isError ? (
        <ErrorState
          title="Daftar kejadian belum tersedia"
          message={error?.message}
          action={
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              Coba lagi
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {/* Toolbar filter */}
          <div className="panel flex flex-col gap-3 p-3.5 md:flex-row md:items-end">
            <div className="w-full md:max-w-xs">
              <Input
                id="event-search"
                type="search"
                label="Cari kejadian"
                placeholder="Judul, lokasi, kategori, atau id..."
                value={term}
                onChange={(event) => setTerm(event.target.value)}
              />
            </div>

            <div className="max-w-full overflow-x-auto no-scrollbar">
              <span className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Kategori
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategory('all')}
                  className={`whitespace-nowrap rounded-pill px-3 py-1.5 text-[11px] font-semibold transition ${
                    category === 'all'
                      ? 'bg-accent text-slate-950 shadow-glow-sm'
                      : 'border border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-100'
                  }`}
                >
                  Semua
                </button>
                {categories.map((value) => (
                  <button
                    key={String(value)}
                    type="button"
                    onClick={() => setCategory(String(value))}
                    className={`whitespace-nowrap rounded-pill px-3 py-1.5 text-[11px] font-semibold transition ${
                      category === String(value)
                        ? 'bg-accent text-slate-950 shadow-glow-sm'
                        : 'border border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {categoryLabel(value)}
                  </button>
                ))}
              </div>
            </div>

            <label className="md:ml-auto md:w-44" htmlFor="event-sort">
              <span className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Urutan
              </span>
              <select
                id="event-sort"
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value)}
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-[12.5px] text-slate-100 transition focus:border-accent/50 focus:outline-none focus:ring-1 focus:ring-accent/30"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value} className="bg-surface-raised">
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-3 rounded-card border border-white/[0.07] bg-surface-raised px-4 py-8">
              <Spinner />
              <span className="text-[12px] text-slate-300">Memuat data kejadian dari backend...</span>
            </div>
          ) : events.length === 0 ? (
            <EmptyState
              title="Belum ada data kejadian"
              description="Backend merespons tanpa isi. Daftar akan terisi otomatis saat backend mulai mengirim data MAGMA."
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Tidak ada kejadian yang cocok"
              description="Coba ubah kata pencarian atau filter kategori."
              action={
                hasActiveFilter ? (
                  <Button size="sm" variant="secondary" onClick={resetFilters}>
                    Reset pencarian & filter
                  </Button>
                ) : null
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((event) => (
                <EventCard key={String(event.id)} event={event} />
              ))}
            </div>
          )}
        </div>
      )}
    </Page>
  )
}
