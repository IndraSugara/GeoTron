import { Link } from 'react-router-dom'
import { formatDateTime, formatCoordinate, formatRelativeTime } from '../../utils/format.js'
import { hasCoordinates } from '../../services/events.js'

const DOMAIN = {
  eruption: {
    label: 'Letusan Gunung Api',
    tone: 'text-rose-300 bg-rose-500/10 ring-rose-400/25',
    icon: 'M12 3.5 6.75 20.5h10.5L12 3.5Zm0 4.2 3 9.3h-6l3-9.3Z',
  },
  earthquake: {
    label: 'Gempa Bumi',
    tone: 'text-amber-300 bg-amber-500/10 ring-amber-400/25',
    icon: 'M2.5 12h3.2l2-5 3 10 2.6-7 1.8 4h6.4',
  },
  ground_movement: {
    label: 'Gerakan Tanah',
    tone: 'text-emerald-300 bg-emerald-500/10 ring-emerald-400/25',
    icon: 'm3 18 6-9 3.2 4.6L15 8.5 21 18H3Z',
  },
}

function domainOf(event) {
  return (
    DOMAIN[event.domain] ?? {
      label: event.domainLabel ?? 'Lainnya',
      tone: 'text-slate-300 bg-white/5 ring-white/10',
      icon: 'M12 6v12m6-6H6',
    }
  )
}

export default function EventCard({ event }) {
  const domain = domainOf(event)
  const relative = formatRelativeTime(event.occurredAt)

  return (
    <Link
      to={`/events/${encodeURIComponent(event.id)}`}
      className="group panel relative flex flex-col gap-2.5 overflow-hidden p-4 transition hover:border-accent/40 hover:bg-surface-overlay/60"
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-pill px-2 py-0.5 text-[10px] font-semibold ring-1 ${domain.tone}`}>
          <svg
            viewBox="0 0 24 24"
            className="h-3 w-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={domain.icon} />
          </svg>
          {event.domainLabel ?? domain.label}
        </span>
        {event.officialStatus ? (
          <span className="rounded-pill bg-amber-500/10 px-2 py-0.5 text-[9.5px] font-semibold text-amber-300 ring-1 ring-amber-400/25">
            {event.officialStatus}
          </span>
        ) : null}
      </div>

      <h3 className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-slate-100 transition group-hover:text-accent">
        {event.title ?? `Kejadian ${event.id}`}
      </h3>

      <dl className="mt-auto grid grid-cols-1 gap-1.5 text-[10.5px] text-slate-500">
        <div className="flex items-center gap-1.5">
          <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0 text-slate-600" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="12" cy="12" r="8" />
            <path strokeLinecap="round" d="M12 7.5V12l3 2" />
          </svg>
          <span className="truncate text-slate-400">{formatDateTime(event.occurredAt)}</span>
          {relative ? <span className="ml-auto shrink-0 text-slate-600">{relative}</span> : null}
        </div>
        <div className="flex items-center gap-1.5">
          <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0 text-slate-600" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
            <circle cx="12" cy="10" r="2.2" />
          </svg>
          <span className="truncate">{event.lokasi ?? 'Lokasi tidak tercantum'}</span>
        </div>
        {hasCoordinates(event) ? (
          <div className="flex items-center gap-1.5">
            <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0 text-slate-600" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="8" />
              <path strokeLinecap="round" d="M4 12h16M12 4v16" />
            </svg>
            <span className="truncate font-mono text-[10px]">
              {formatCoordinate(event.latitude, event.longitude)}
            </span>
          </div>
        ) : null}
      </dl>

      <span className="absolute bottom-3 right-3 text-[10.5px] font-semibold text-accent opacity-0 transition group-hover:opacity-100">
        Detail →
      </span>
    </Link>
  )
}
