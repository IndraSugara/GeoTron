/**
 * Bingkai standar satu halaman: judul opsional + area konten.
 * Header global (pencarian/notifikasi) dirender AppShell.
 */
import LastUpdated from './LastUpdated.jsx'

export default function Page({
  title,
  subtitle,
  lastUpdated,
  lastUpdatedLabel,
  actions = null,
  children,
  maxWidth = 'max-w-[1400px]',
}) {
  return (
    <main className="flex-1 px-4 pb-10 pt-5 md:px-6 md:pb-12 md:pt-6">
      <div className={`mx-auto w-full ${maxWidth}`}>
        {title ? (
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow">GeoTron · MAGMA Indonesia</p>
              <h1 className="mt-1 truncate text-xl font-semibold tracking-tight text-white md:text-[22px]">
                {title}
              </h1>
              {subtitle ? (
                <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {actions}
              {lastUpdated !== undefined ? (
                <LastUpdated value={lastUpdated} label={lastUpdatedLabel} />
              ) : null}
            </div>
          </div>
        ) : null}
        {children}
      </div>
    </main>
  )
}
