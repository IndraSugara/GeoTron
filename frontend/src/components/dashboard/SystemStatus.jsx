import { formatDateTime } from '../../utils/format.js'

/**
 * Status Sistem: kondisi koneksi, backend, dan sinkronisasi terakhir.
 * Grafik di bawah adalah distribusi kejadian per 2 jam pada 24 jam terakhir
 * dari data yang benar-benar termuat (bukan ilustrasi).
 */
function StatusCircle({ label, value, tone, icon }) {
  const tones = {
    ok: 'text-emerald-300 ring-emerald-400/30 bg-emerald-500/10',
    warn: 'text-amber-300 ring-amber-400/30 bg-amber-500/10',
    bad: 'text-rose-300 ring-rose-400/30 bg-rose-500/10',
    idle: 'text-slate-400 ring-white/10 bg-white/[0.04]',
  }
  return (
    <div className="flex flex-1 flex-col items-center gap-1.5 text-center">
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-full ring-1 ${tones[tone] ?? tones.idle}`}
      >
        {icon}
      </span>
      <span className="text-[9.5px] uppercase tracking-[0.12em] text-slate-500">{label}</span>
      <span className="text-[11px] font-semibold text-slate-200">{value}</span>
    </div>
  )
}

function Sparkline({ series }) {
  const width = 260
  const height = 46
  const max = Math.max(1, ...series.map((point) => point.count))
  const step = series.length > 1 ? width / (series.length - 1) : width

  const points = series.map((point, index) => {
    const x = index * step
    const y = height - 4 - (point.count / max) * (height - 10)
    return [x, y]
  })

  const line = points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const area = `${line} L${width} ${height} L0 ${height} Z`

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 h-12 w-full" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="statusArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#statusArea)" />
      <path d={line} fill="none" stroke="#22d3ee" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      {points.length > 0 ? (
        <circle cx={points.at(-1)[0]} cy={points.at(-1)[1]} r="2.4" fill="#67e8f9" />
      ) : null}
    </svg>
  )
}

export default function SystemStatus({
  online,
  backendOk,
  loading,
  lastSync,
  series = [],
}) {
  return (
    <section className="panel flex h-full flex-col p-4">
      <header className="mb-3 flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent/10 text-accent ring-1 ring-accent/20">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="3.5" y="10.5" width="4" height="9" rx="1" />
            <rect x="10" y="5.5" width="4" height="14" rx="1" />
            <rect x="16.5" y="13" width="4" height="6.5" rx="1" />
          </svg>
        </span>
        <h2 className="text-[13px] font-semibold text-slate-100">Status Sistem</h2>
        <span className="ml-auto text-[9.5px] uppercase tracking-[0.14em] text-slate-600">24 jam</span>
      </header>

      <div className="flex items-start gap-1">
        <StatusCircle
          label="Koneksi"
          value={online ? 'Online' : 'Offline'}
          tone={online ? 'ok' : 'warn'}
          icon={
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path strokeLinecap="round" d="M8.5 15.5a5 5 0 0 1 7 0M5.5 12.2a9 9 0 0 1 13 0M2.8 9a13 13 0 0 1 18.4 0" />
              <circle cx="12" cy="18.5" r="1.1" fill="currentColor" stroke="none" />
            </svg>
          }
        />
        <StatusCircle
          label="Backend"
          value={loading ? 'Memuat' : backendOk ? 'Terhubung' : 'Terputus'}
          tone={loading ? 'idle' : backendOk ? 'ok' : 'bad'}
          icon={
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <rect x="4" y="4" width="16" height="6" rx="2" />
              <rect x="4" y="14" width="16" height="6" rx="2" />
              <path strokeLinecap="round" d="M8 7h.01M8 17h.01" />
            </svg>
          }
        />
        <StatusCircle
          label="Sinkronisasi"
          value={lastSync ? 'Selesai' : '—'}
          tone={lastSync ? 'ok' : 'idle'}
          icon={
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M20 12a8 8 0 1 1-2.34-5.66M20 4.5V9h-4.5" />
            </svg>
          }
        />
      </div>

      <Sparkline series={series.length > 0 ? series : [{ count: 0 }]} />

      <p className="mt-auto flex items-center justify-between text-[10px] text-slate-500">
        <span>Terakhir sinkron</span>
        <span className="font-medium text-slate-300">
          {lastSync ? formatDateTime(lastSync) : 'belum tersedia'}
        </span>
      </p>
    </section>
  )
}
