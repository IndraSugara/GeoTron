import { Link } from 'react-router-dom'

const TILES = [
  {
    to: '/map',
    label: 'Jelajahi Peta 3D',
    hint: 'Globe interaktif',
    gradient: 'from-cyan-500/30 via-sky-600/10 to-transparent',
    icon: 'm21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9',
  },
  {
    to: '/events',
    label: 'Lihat Kejadian',
    hint: 'Event explorer',
    gradient: 'from-violet-500/25 via-indigo-600/10 to-transparent',
    icon: 'M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm0 5.25h.007v.008H3.75V12Zm0 5.25h.007v.008H3.75v-.008Z',
  },
  {
    to: '/offline',
    label: 'Download Area',
    hint: 'Offline field kit',
    gradient: 'from-emerald-500/25 via-teal-600/10 to-transparent',
    icon: 'M12 16.5V9.75m0 0 3 3m-3-3-3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3.5 3.5 0 0 1 1.675 6.667A3.75 3.75 0 0 1 17.25 19.5H6.75Z',
  },
  {
    to: '/spatial',
    label: 'Spatial Report',
    hint: 'Konteks lokasi',
    gradient: 'from-amber-500/25 via-orange-600/10 to-transparent',
    icon: 'M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z',
  },
]

export default function QuickAccess() {
  return (
    <section className="panel flex h-full flex-col p-4">
      <header className="mb-3 flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent/10 text-accent ring-1 ring-accent/20">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 2.75 5.5 13.5H11l-1 7.75 7.5-10.75H12l1-7.75Z" />
          </svg>
        </span>
        <h2 className="text-[13px] font-semibold text-slate-100">Akses Cepat</h2>
      </header>

      <div className="grid flex-1 grid-cols-2 gap-2">
        {TILES.map((tile) => (
          <Link
            key={tile.to}
            to={tile.to}
            className={`group relative flex flex-col justify-between overflow-hidden rounded-xl border border-white/[0.07] bg-gradient-to-br ${tile.gradient} p-2.5 transition hover:border-accent/40`}
          >
            <span className="absolute inset-0 opacity-40 [background-image:radial-gradient(circle_at_80%_10%,rgba(255,255,255,0.16),transparent_55%)]" />
            <span className="relative flex items-center justify-between">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 text-slate-200 transition group-hover:text-accent"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={tile.icon} />
              </svg>
              <svg
                viewBox="0 0 24 24"
                className="h-3 w-3 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-accent"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m0 0-5-5m5 5-5 5" />
              </svg>
            </span>
            <span className="relative mt-3 block">
              <span className="block truncate text-[11px] font-semibold text-slate-100">{tile.label}</span>
              <span className="block truncate text-[9.5px] text-slate-400">{tile.hint}</span>
            </span>
          </Link>
        ))}
      </div>

      <Link
        to="/geofact"
        className="mt-2.5 flex items-center justify-between rounded-xl border border-accent/30 bg-gradient-to-r from-accent/15 via-cyan-500/10 to-transparent px-3 py-2 text-xs transition hover:border-accent/60"
      >
        <div>
          <span className="block font-semibold text-accent">GeoFact</span>
          <span className="block text-[10px] text-slate-400">Cerita data geohazard interaktif</span>
        </div>
        <span className="font-mono text-xs font-bold text-accent">Buka →</span>
      </Link>
    </section>
  )
}
