import { Link } from 'react-router-dom'
import EventListItem from '../events/EventListItem.jsx'

export default function RecentEvents({ events = [], loading = false }) {
  return (
    <section className="panel flex h-full flex-col p-4">
      <header className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent/10 text-accent ring-1 ring-accent/20">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 12h3l2-6 4 12 3-7 2 1h4" />
            </svg>
          </span>
          <h2 className="text-[13px] font-semibold text-slate-100">Kejadian Terbaru</h2>
        </div>
        <Link to="/events" className="text-[10.5px] font-semibold text-accent hover:underline">
          Lihat semua →
        </Link>
      </header>

      {loading ? (
        <ul className="flex-1 space-y-2">
          {[0, 1, 2, 3].map((index) => (
            <li key={index} className="flex items-center gap-3 px-2 py-2.5">
              <span className="h-9 w-9 animate-pulse rounded-lg bg-white/5" />
              <span className="flex-1">
                <span className="block h-2.5 w-3/4 animate-pulse rounded bg-white/5" />
                <span className="mt-1.5 block h-2 w-1/3 animate-pulse rounded bg-white/[0.03]" />
              </span>
            </li>
          ))}
        </ul>
      ) : events.length === 0 ? (
        <p className="flex-1 py-8 text-center text-[11.5px] text-slate-500">
          Belum ada kejadian untuk ditampilkan.
        </p>
      ) : (
        <ul className="flex-1 divide-y divide-white/[0.04]">
          {events.slice(0, 5).map((event) => (
            <EventListItem key={String(event.id)} event={event} />
          ))}
        </ul>
      )}
    </section>
  )
}
