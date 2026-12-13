import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ConnectionBadge from './ConnectionBadge.jsx'

/**
 * Header global: pencarian, status koneksi, notifikasi, dan avatar.
 * Pencarian mengirim pengguna ke /events?q=... (Event Explorer memakai
 * query param tersebut sebagai kata kunci awal).
 */
export default function Header({ onOpenSidebar }) {
  const navigate = useNavigate()
  const [term, setTerm] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const submit = (event) => {
    event.preventDefault()
    const query = term.trim()
    navigate(query ? `/events?q=${encodeURIComponent(query)}` : '/events')
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-surface/80 px-4 py-3 backdrop-blur-xl md:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Buka menu"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-slate-100 md:hidden"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
          </svg>
        </button>

        <form onSubmit={submit} className="relative w-full max-w-[440px]">
          <svg
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.2-3.2" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Cari lokasi, jenis kejadian, atau kata kunci..."
            aria-label="Cari lokasi, jenis kejadian, atau kata kunci"
            className="h-10 w-full rounded-xl border border-white/[0.07] bg-white/[0.035] pl-10 pr-16 text-[13px] text-slate-100 placeholder:text-slate-500 transition focus:border-accent/50 focus:bg-white/[0.05] focus:outline-none focus:ring-1 focus:ring-accent/30"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 sm:block">
            Ctrl K
          </kbd>
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <div className="hidden sm:block">
            <ConnectionBadge />
          </div>

          <button
            type="button"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-slate-300 transition hover:border-accent/40 hover:text-accent"
            aria-label="Notifikasi"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
            </svg>
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-rose-400 ring-2 ring-surface" />
          </button>

          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-cyan-600 text-[13px] font-bold text-slate-950 ring-2 ring-white/10">
            N
          </div>
        </div>
      </div>
    </header>
  )
}
