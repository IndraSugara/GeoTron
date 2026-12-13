/**
 * Panel "Informasi Lokasi" — kartu detail kejadian yang dipilih di peta.
 * Menampilkan hanya field yang benar-benar tersedia dari backend; foto CCTV
 * resmi MAGMA dipakai bila ada, dengan latar gradien sebagai fallback.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDateTime, stripHtml } from '../../utils/format.js'
import { hasCoordinates } from '../../services/events.js'

const DOMAIN_TONE = {
  eruption: { badge: 'bg-rose-500/90', label: 'Letusan Gunung Api' },
  earthquake: { badge: 'bg-amber-500/90', label: 'Gempa Bumi' },
  ground_movement: { badge: 'bg-emerald-500/90', label: 'Gerakan Tanah' },
}

function toneOf(event) {
  return (
    DOMAIN_TONE[event?.domain] ?? {
      badge: 'bg-slate-600/90',
      label: event?.domainLabel ?? 'Kejadian',
    }
  )
}

function MetaRow({ icon, label, value }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/[0.05] text-slate-400 ring-1 ring-white/[0.07]">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[9.5px] uppercase tracking-[0.14em] text-slate-500">{label}</p>
        <p className="truncate text-[11.5px] font-medium text-slate-200">{value}</p>
      </div>
    </div>
  )
}

export default function LocationPanel({ event, className = '', compact = false }) {
  const [imageFailed, setImageFailed] = useState(false)
  const tone = toneOf(event)
  const description = stripHtml(event?.description)
  const showImage = Boolean(event?.photoUrl) && !imageFailed

  return (
    <div className={`glass overflow-hidden shadow-panel ${className}`}>
      {/* Foto / latar */}
      <div className="relative h-28 w-full overflow-hidden bg-gradient-to-br from-slate-800 via-slate-900 to-black">
        {showImage ? (
          <img
            src={event.photoUrl}
            alt={`Citra resmi ${event.title ?? 'kejadian'}`}
            className="h-full w-full object-cover"
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="absolute inset-0">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(251,113,133,0.35),transparent_55%)]" />
            <svg viewBox="0 0 320 120" className="absolute inset-0 h-full w-full" aria-hidden="true" preserveAspectRatio="none">
              <path d="M0 120 80 46l42 44 34-58 54 60 34-28 76 56Z" fill="#0f2536" opacity="0.9" />
              <path d="M0 120 84 72l40 30 40-42 50 46 36-18 70 32Z" fill="#143247" opacity="0.9" />
            </svg>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#070f1b] via-[#070f1b]/30 to-transparent" />
        <span
          className={`absolute bottom-2 left-3 rounded-pill px-2 py-0.5 text-[9.5px] font-semibold text-white shadow ${tone.badge}`}
        >
          {event?.domainLabel ?? tone.label}
        </span>
        {event?.officialStatus ? (
          <span className="absolute bottom-2 right-3 rounded-pill bg-black/55 px-2 py-0.5 text-[9.5px] font-semibold text-amber-200 ring-1 ring-amber-300/30 backdrop-blur">
            {event.officialStatus}
          </span>
        ) : null}
      </div>

      <div className="p-3.5">
        <h3 className="truncate text-[15px] font-semibold leading-tight text-white">
          {event?.title ?? 'Belum ada kejadian dipilih'}
        </h3>
        <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
          <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
            <circle cx="12" cy="10" r="2.4" />
          </svg>
          <span className="truncate">{event?.lokasi ?? (event && hasCoordinates(event) ? 'Koordinat tersedia' : 'Lokasi tidak tersedia')}</span>
        </p>

        {event ? (
          <div className={`mt-3 grid gap-2.5 ${compact ? '' : 'grid-cols-1'}`}>
            <MetaRow
              label="Waktu Kejadian"
              value={formatDateTime(event.occurredAt)}
              icon={
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
                  <path strokeLinecap="round" d="M3.5 9.5h17M8 3.5v3M16 3.5v3" />
                </svg>
              }
            />
            <MetaRow
              label="Publikasi"
              value={formatDateTime(event.updatedAt ?? event.fetchedAt)}
              icon={
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <circle cx="12" cy="12" r="8" />
                  <path strokeLinecap="round" d="M12 7.5V12l3 2" />
                </svg>
              }
            />
            <MetaRow
              label="Sumber"
              value={event.sourceName ?? 'MAGMA Indonesia'}
              icon={
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 6.75h15v10.5h-15zM4.5 7.5l7.5 5.25L19.5 7.5" />
                </svg>
              }
            />
          </div>
        ) : null}

        {description ? (
          <p className="mt-3 line-clamp-4 text-[11px] leading-relaxed text-slate-400">{description}</p>
        ) : null}

        {event ? (
          <Link
            to={`/events/${encodeURIComponent(event.id)}`}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-accent/30 bg-accent/[0.07] px-3 py-2 text-[11.5px] font-semibold text-accent transition hover:border-accent/60 hover:bg-accent/15"
          >
            Lihat Detail
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 rotate-45" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m0 0-5-5m5 5-5 5" />
            </svg>
          </Link>
        ) : null}
      </div>
    </div>
  )
}
