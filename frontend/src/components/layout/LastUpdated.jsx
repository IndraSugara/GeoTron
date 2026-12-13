import { formatRelativeTime, formatDateTime } from '../../utils/format.js'

/**
 * Penanda waktu pada header halaman.
 *
 * label = makna waktu yang dikirim halaman:
 * - 'Diperbarui' bila nilai berasal dari waktu pembaruan data backend.
 * - 'Diambil' bila nilai hanya waktu aplikasi mengambil data (React
 *   Query dataUpdatedAt). Jangan menampilkan waktu ambil data sebagai
 *   waktu pembaruan resmi MAGMA.
 */
export default function LastUpdated({ value, label = 'Diperbarui' }) {
  if (!value) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-pill border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-slate-500">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-600" aria-hidden="true" />
        Belum ada data
      </span>
    )
  }
  const relative = formatRelativeTime(value)
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-pill border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10.5px] text-slate-400"
      title={`${label}: ${formatDateTime(value)}`}
    >
      <svg viewBox="0 0 24 24" className="h-3 w-3 text-accent/70" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <circle cx="12" cy="12" r="8.25" />
        <path strokeLinecap="round" d="M12 7.5V12l3 1.75" />
      </svg>
      {label} {relative ?? formatDateTime(value)}
    </span>
  )
}
