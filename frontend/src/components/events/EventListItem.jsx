import { Link } from 'react-router-dom'
import { formatDateTime, formatCoordinate, formatRelativeTime } from '../../utils/format.js'
import { hasCoordinates } from '../../services/events.js'

const DOMAIN_STYLE = {
  eruption: {
    label: 'Letusan',
    tone: 'bg-rose-500/12 text-rose-300 ring-1 ring-rose-400/30',
    tile: 'bg-rose-500/12 text-rose-300 ring-rose-400/25',
    icon: 'M12 3.5 6.75 20.5h10.5L12 3.5Zm0 3.6 2.9 9.4h-5.8l2.9-9.4Z',
  },
  earthquake: {
    label: 'Gempa',
    tone: 'bg-amber-500/12 text-amber-300 ring-1 ring-amber-400/30',
    tile: 'bg-amber-500/12 text-amber-300 ring-amber-400/25',
    icon: 'M2.5 12h3.2l2-5 3 10 2.6-7 1.8 4h6.4',
  },
  ground_movement: {
    label: 'Gerakan Tanah',
    tone: 'bg-emerald-500/12 text-emerald-300 ring-1 ring-emerald-400/30',
    tile: 'bg-emerald-500/12 text-emerald-300 ring-emerald-400/25',
    icon: 'm3 18 6-9 3.2 4.6L15 8.5 21 18H3Z',
  },
}

function domainStyle(domain) {
  return (
    DOMAIN_STYLE[domain] ?? {
      label: domain ?? 'Lainnya',
      tone: 'bg-white/5 text-slate-300 ring-1 ring-white/10',
      tile: 'bg-white/5 text-slate-400 ring-white/10',
      icon: 'M12 6v12m6-6H6',
    }
  )
}

export default function EventListItem({ event }) {
  const style = domainStyle(event.domain)
  const locationText =
    event.lokasi ??
    (hasCoordinates(event) ? formatCoordinate(event.latitude, event.longitude) : null)
  const relative = formatRelativeTime(event.occurredAt)

  return (
    <li>
      <Link
        to={`/events/${encodeURIComponent(event.id)}`}
        className="group flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-white/[0.04]"
      >
        <span
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ${style.tile}`}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={style.icon} />
          </svg>
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-medium text-slate-100 transition-colors group-hover:text-accent">
            {event.title ?? `Kejadian ${event.id}`}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-slate-500">
            <span className={`inline-flex items-center rounded-pill px-1.5 py-px font-semibold ${style.tone}`}>
              {style.label}
            </span>
            {locationText ? <span className="truncate">· {locationText}</span> : null}
          </span>
        </span>

        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-[10px] text-slate-500">
            {relative ?? formatDateTime(event.occurredAt)}
          </span>
          {event.officialStatus ? (
            <span className="rounded-pill bg-amber-500/10 px-1.5 py-px text-[9.5px] font-semibold text-amber-300 ring-1 ring-amber-400/25">
              {event.officialStatus}
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  )
}
