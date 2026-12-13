import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import useOnlineStatus from '../../hooks/useOnlineStatus.js'
import useEvents from '../../hooks/useEvents.js'
import { formatDateTime, formatRelativeTime } from '../../utils/format.js'

const NAV_ITEMS = [
  {
    to: '/',
    label: 'Dashboard',
    hint: 'Ringkasan & Peta',
    icon: 'M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z',
  },
  {
    to: '/events',
    label: 'Daftar Kejadian',
    hint: 'Event Explorer',
    icon: 'M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm0 5.25h.007v.008H3.75V12Zm0 5.25h.007v.008H3.75v-.008Z',
  },
  {
    to: '/map',
    label: 'Peta 3D',
    hint: 'Map Explorer',
    icon: 'm21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9',
  },
  {
    to: '/offline',
    label: 'Area Offline',
    hint: 'Offline Field Kit',
    icon: 'M12 16.5V9.75m0 0 3 3m-3-3-3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3.5 3.5 0 0 1 1.675 6.667A3.75 3.75 0 0 1 17.25 19.5H6.75Z',
  },
  {
    to: '/spatial',
    label: 'Spatial Report',
    hint: 'Konteks Lokasi',
    icon: 'M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z',
  },
  {
    to: '/geofact',
    label: 'GeoFact',
    hint: 'Data Storytelling',
    icon: 'M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456Z',
  },
]

function NavIcon({ d }) {
  return (
    <svg
      className="h-[18px] w-[18px] shrink-0"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  )
}

export default function Sidebar({ open, onClose }) {
  const linkClass = ({ isActive }) =>
    `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-150 ${
      isActive
        ? 'bg-accent/12 text-accent shadow-inset-line'
        : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
    }`

  const nav = (
    <nav className="flex flex-col gap-1" aria-label="Navigasi utama">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={linkClass}
          onClick={onClose}
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <span className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-accent" />
              ) : null}
              <NavIcon d={item.icon} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium leading-tight">
                  {item.label}
                </span>
                <span className="block truncate text-[10.5px] leading-tight text-slate-500 group-hover:text-slate-400">
                  {item.hint}
                </span>
              </span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )

  const inner = (
    <div className="topo flex h-full flex-col bg-gradient-to-b from-[#071320] via-[#050e18] to-[#040b13]">
      <div className="px-4 pb-4 pt-5">
        <Brand />
      </div>
      <div className="flex-1 overflow-y-auto px-2.5">{nav}</div>
      <div className="px-3 pb-4 pt-3">
        <SidebarStatus />
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop */}
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 border-r border-white/[0.06] md:block">
        {inner}
      </aside>

      {/* Drawer mobile */}
      {open ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="absolute inset-y-0 left-0 w-[268px] border-r border-white/10 shadow-panel">
            {inner}
          </div>
        </div>
      ) : null}
    </>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-3 px-1">
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent/25 to-cyan-500/5 ring-1 ring-accent/40">
        <svg
          className="h-5 w-5 text-accent"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m3 19 6.5-11 3.4 5.5 2.1-3 6 8.5H3Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 8 7.5 11.5" opacity="0.7" />
        </svg>
        <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-50" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-[15px] font-bold leading-tight tracking-tight text-white">GeoTron</p>
        <p className="text-[10.5px] font-medium leading-tight text-slate-400">
          Geohazard Explorer
        </p>
      </div>
    </div>
  )
}

function SidebarStatus() {
  const online = useOnlineStatus()
  const { meta } = useEvents()
  // `now` hanya pemicu re-render agar teks waktu relatif ikut segar.
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  // meta.fetched_at = saat backend mengambil data dari MAGMA, bukan waktu
  // publikasi resmi; labelnya karena itu 'diambil'.
  const fetchedAt = meta?.fetched_at ?? null
  const relative = fetchedAt ? formatRelativeTime(fetchedAt, now) : null

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
      <div className="flex items-center gap-2">
        <span
          className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-amber-400'} ${
            online ? 'animate-pulse-glow' : ''
          }`}
          aria-hidden="true"
        />
        <span
          className={`text-[12px] font-semibold ${online ? 'text-emerald-300' : 'text-amber-300'}`}
        >
          {online ? 'Online' : 'Offline'}
        </span>
        <span className="ml-auto text-[10px] text-slate-500">
          {online ? 'Terhubung' : 'Tanpa koneksi'}
        </span>
      </div>

      <div className="mt-2.5 flex items-start gap-2 border-t border-white/[0.06] pt-2.5">
        <svg
          viewBox="0 0 24 24"
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8.25" />
          <path strokeLinecap="round" d="M12 7.5V12l3 1.75" />
        </svg>
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">
            Data terakhir diambil
          </p>
          <p className="truncate text-[11px] font-medium text-slate-300" title={fetchedAt ? formatDateTime(fetchedAt) : undefined}>
            {relative ?? 'belum ada data'}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-[10px] text-slate-500">
        <span>MAGMA Indonesia</span>
        <span className="rounded-full bg-white/5 px-2 py-0.5 font-mono text-[9px] text-slate-400">
          v1.0.0
        </span>
      </div>
    </div>
  )
}
