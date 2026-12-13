/**
 * Kartu statistik dashboard. Semua angka berasal dari data yang benar-benar
 * dimuat — tidak ada persentase karangan; badge menampilkan proporsi nyata
 * terhadap total kejadian yang termuat.
 */
const DOMAIN_CARDS = [
  {
    key: 'eruption',
    label: 'Letusan Gunung Api',
    tone: 'from-rose-500/25 via-rose-500/5',
    accent: 'text-rose-300',
    ring: 'ring-rose-400/25',
    icon: 'M12 3.5 6.75 20.5h10.5L12 3.5Zm0 4.2 3 9.3h-6l3-9.3Z',
    art: 'eruption',
  },
  {
    key: 'earthquake',
    label: 'Gempa Bumi',
    tone: 'from-amber-400/25 via-amber-400/5',
    accent: 'text-amber-300',
    ring: 'ring-amber-400/25',
    icon: 'M2.5 12h3.2l2-5 3 10 2.6-7 1.8 4h6.4',
    art: 'quake',
  },
  {
    key: 'ground_movement',
    label: 'Gerakan Tanah',
    tone: 'from-emerald-400/25 via-emerald-400/5',
    accent: 'text-emerald-300',
    ring: 'ring-emerald-400/25',
    icon: 'm3 18 6-9 3.2 4.6L15 8.5 21 18H3Z',
    art: 'ground',
  },
]

function Art({ kind, className = '' }) {
  if (kind === 'eruption') {
    return (
      <svg viewBox="0 0 160 120" className={className} aria-hidden="true" preserveAspectRatio="none">
        <defs>
          <linearGradient id="smoke" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fda4af" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#fda4af" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="112" cy="34" r="16" fill="url(#smoke)" />
        <circle cx="126" cy="24" r="11" fill="url(#smoke)" />
        <circle cx="101" cy="22" r="8" fill="url(#smoke)" />
        <path d="M72 120 112 62l40 58Z" fill="#fb7185" opacity="0.22" />
        <path d="M112 62l9 14-18 0Z" fill="#fda4af" opacity="0.5" />
      </svg>
    )
  }
  if (kind === 'quake') {
    return (
      <svg viewBox="0 0 160 120" className={className} aria-hidden="true" preserveAspectRatio="none">
        <path
          d="M0 78h18l7-22 9 44 9-56 8 40 7-22 9 14 8-8h30l7-16 8 30 7-14h27"
          fill="none"
          stroke="#fbbf24"
          strokeOpacity="0.35"
          strokeWidth="1.6"
        />
        <path
          d="M0 92h22l8-14 10 26 9-34 8 22 9 0 8-8h34l8 10 9-20 8 12h25"
          fill="none"
          stroke="#fbbf24"
          strokeOpacity="0.18"
          strokeWidth="1.2"
        />
      </svg>
    )
  }
  if (kind === 'ground') {
    return (
      <svg viewBox="0 0 160 120" className={className} aria-hidden="true" preserveAspectRatio="none">
        <path d="M0 120 40 58l26 34 22-46 32 44 20-22 20 52Z" fill="#34d399" opacity="0.14" />
        <path d="M0 120 46 74l24 26 20-30 30 34 18-14 22 30Z" fill="#34d399" opacity="0.18" />
        <path d="M0 120 54 92l28 18 24-16 30 20 24-10Z" fill="#34d399" opacity="0.24" />
      </svg>
    )
  }
  /* total: silhouette + grafik aktivitas */
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden="true" preserveAspectRatio="none">
      <path d="M0 120 36 70l22 26 20-38 30 40 18-20 34 42Z" fill="#22d3ee" opacity="0.12" />
      <path
        d="M0 96l20-10 18 8 20-22 18 14 20-26 18 18 20-12 26 10"
        fill="none"
        stroke="#22d3ee"
        strokeOpacity="0.55"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function StatCard({ label, value, badge, icon, tone, accent, ring, art, loading }) {
  return (
    <div
      className={`relative overflow-hidden rounded-card border border-white/[0.07] bg-gradient-to-br ${tone} to-transparent bg-surface-raised p-4 shadow-panel`}
    >
      <Art kind={art} className="pointer-events-none absolute inset-y-0 right-0 h-full w-2/3" />
      <div className="relative">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] ring-1 ${ring} ${accent}`}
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
              <path d={icon} />
            </svg>
          </span>
          <p className="text-[11px] font-medium leading-tight text-slate-300">{label}</p>
        </div>

        <div className="mt-3 flex items-end gap-2">
          <p className="text-[30px] font-bold leading-none tracking-tight text-white">
            {loading ? '—' : value}
          </p>
          {badge ? (
            <span className="mb-1 inline-flex items-center gap-1 rounded-pill bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-400/25">
              <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="currentColor" aria-hidden="true">
                <path d="M6 2 10 8H2Z" />
              </svg>
              {badge}
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-[10px] text-slate-500">kejadian dimuat</p>
      </div>
    </div>
  )
}

export default function StatCards({ counts, total, loading }) {
  const cards = [
    {
      key: 'total',
      label: 'Kejadian Dimuat',
      value: total,
      badge: loading ? null : '100%',
      icon: 'M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z',
      tone: 'from-cyan-500/25 via-cyan-500/5',
      accent: 'text-cyan-300',
      ring: 'ring-cyan-400/25',
      art: 'total',
    },
    ...DOMAIN_CARDS.map((card) => ({
      ...card,
      value: counts[card.key] ?? 0,
      badge:
        !loading && total > 0
          ? `${Math.round(((counts[card.key] ?? 0) / total) * 100)}%`
          : null,
    })),
  ]

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <StatCard key={card.key} {...card} loading={loading} />
      ))}
    </div>
  )
}
