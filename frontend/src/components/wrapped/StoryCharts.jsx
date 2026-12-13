import { useMemo, useState } from 'react'

const CATEGORY_COLORS = {
  eruption: { bar: 'from-rose-400 to-orange-400', dot: 'bg-rose-400', text: 'text-rose-300', segment: 'bg-rose-400' },
  earthquake: { bar: 'from-amber-400 to-yellow-300', dot: 'bg-amber-400', text: 'text-amber-300', segment: 'bg-amber-400' },
  ground_movement: { bar: 'from-emerald-400 to-teal-300', dot: 'bg-emerald-400', text: 'text-emerald-300', segment: 'bg-emerald-400' },
  vona: { bar: 'from-sky-400 to-cyan-300', dot: 'bg-sky-400', text: 'text-sky-300', segment: 'bg-sky-400' },
  press_release: { bar: 'from-violet-400 to-fuchsia-400', dot: 'bg-violet-400', text: 'text-violet-300', segment: 'bg-violet-400' },
}

const STACK_KEYS = ['eruption', 'earthquake', 'ground_movement', 'vona', 'press_release']
const PLOT_HEIGHT_PX = 168

export function CategoryRankingChart({ ranking = [] }) {
  const max = Math.max(1, ...ranking.map((item) => item.count ?? 0))

  return (
    <div className="space-y-3">
      {ranking.map((item, idx) => {
        const tone = CATEGORY_COLORS[item.key] ?? {
          bar: 'from-cyan-400 to-sky-400',
          dot: 'bg-cyan-400',
          text: 'text-cyan-300',
        }
        const widthPct = item.count > 0 ? Math.max(2, Math.round((item.count / max) * 100)) : 0
        return (
          <div key={item.key} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-[11px] font-bold text-slate-500">#{idx + 1}</span>
                <span className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} />
                <span className="truncate font-medium text-slate-100">{item.label}</span>
              </div>
              <div className="shrink-0 font-mono text-[11px] text-slate-300">
                <span className={`font-bold ${tone.text}`}>{item.count.toLocaleString('id-ID')}</span>
                <span className="ml-1.5 text-slate-500">({item.percentage}%)</span>
              </div>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${tone.bar} transition-all duration-700`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function MonthlyTimelineChart({ series = [] }) {
  const [activeMonth, setActiveMonth] = useState(null)
  const [scaleOverride, setScaleOverride] = useState(null)

  const { maxTotal, hasExtremeOutlier } = useMemo(() => {
    const totals = series.map((m) => m.total ?? 0).filter((v) => v > 0).sort((a, b) => a - b)
    const maxVal = totals.length > 0 ? totals[totals.length - 1] : 1
    const medianVal = totals.length > 0 ? totals[Math.floor(totals.length / 2)] : 1
    return {
      maxTotal: Math.max(1, maxVal),
      hasExtremeOutlier: totals.length >= 3 && maxVal > Math.max(1, medianVal) * 6,
    }
  }, [series])

  if (!series || series.length === 0) {
    return (
      <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-xs text-slate-400">
        Data tidak mencukupi untuk menghasilkan insight ini
      </p>
    )
  }

  const scaleMode = scaleOverride ?? (hasExtremeOutlier ? 'log' : 'linear')
  const hovered = series.find((m) => m.month === activeMonth) ?? series[series.length - 1]

  const barHeightPx = (total) => {
    if (!total || total <= 0) return 0
    if (scaleMode === 'log') {
      const ratio = Math.log10(total + 1) / Math.log10(maxTotal + 1)
      return Math.max(6, Math.round(ratio * PLOT_HEIGHT_PX))
    }
    return Math.max(3, Math.round((total / maxTotal) * PLOT_HEIGHT_PX))
  }

  const midTickValue = scaleMode === 'log'
    ? Math.round(Math.sqrt(maxTotal))
    : Math.round(maxTotal / 2)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs">
        <div>
          <span className="text-slate-400">Sorotan bulan: </span>
          <span className="font-semibold text-white">{hovered?.label ?? '-'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="font-semibold text-accent">{hovered?.total ?? 0} catatan</span>
          {hovered?.eruption ? <span className="text-rose-300">VEN {hovered.eruption}</span> : null}
          {hovered?.earthquake ? <span className="text-amber-300">Gempa {hovered.earthquake}</span> : null}
          {hovered?.ground_movement ? <span className="text-emerald-300">GT {hovered.ground_movement}</span> : null}
          {hovered?.vona ? <span className="text-sky-300">VONA {hovered.vona}</span> : null}
          {hovered?.press_release ? <span className="text-violet-300">Rilis {hovered.press_release}</span> : null}

          <div className="ml-1 inline-flex overflow-hidden rounded-lg border border-white/10 bg-surface-deep text-[10px]">
            <button
              type="button"
              onClick={() => setScaleOverride('linear')}
              className={`px-2 py-0.5 font-semibold transition ${
                scaleMode === 'linear' ? 'bg-accent text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Linear
            </button>
            <button
              type="button"
              onClick={() => setScaleOverride('log')}
              className={`px-2 py-0.5 font-semibold transition ${
                scaleMode === 'log' ? 'bg-accent text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
              title="Memudahkan membaca selisih bulan dengan jumlah kecil saat ada lonjakan ekstrem"
            >
              Log
            </button>
          </div>
        </div>
      </div>

      <div className="relative flex gap-2">
        {/* Sumbu Y */}
        <div
          className="flex shrink-0 flex-col justify-between pb-6 pt-5 text-right font-mono text-[9.5px] text-slate-500"
          style={{ height: `${PLOT_HEIGHT_PX + 44}px` }}
          aria-hidden="true"
        >
          <span>{maxTotal}</span>
          <span>{midTickValue}</span>
          <span>0</span>
        </div>

        {/* Area batang dengan garis bantu horizontal */}
        <div className="relative min-w-0 flex-1 overflow-x-auto pb-1">
          <div
            className="pointer-events-none absolute inset-x-0 top-5 flex flex-col justify-between"
            style={{ height: `${PLOT_HEIGHT_PX}px` }}
            aria-hidden="true"
          >
            <div className="border-t border-dashed border-white/10" />
            <div className="border-t border-dashed border-white/10" />
            <div className="border-t border-white/15" />
          </div>

          <div className="relative flex items-end gap-1.5 pt-5">
            {series.map((item) => {
              const total = item.total ?? 0
              const px = barHeightPx(total)
              const isHovered = hovered?.month === item.month
              const stackSum = STACK_KEYS.reduce((sum, key) => sum + (item[key] ?? 0), 0)

              return (
                <div
                  key={item.month}
                  className="flex min-w-[34px] flex-1 flex-col items-center gap-1"
                >
                  <button
                    type="button"
                    onMouseEnter={() => setActiveMonth(item.month)}
                    onFocus={() => setActiveMonth(item.month)}
                    onClick={() => setActiveMonth(item.month)}
                    className="group flex w-full flex-col items-center focus:outline-none"
                    title={`${item.label}: ${total} catatan`}
                  >
                    <span
                      className={`mb-1 font-mono text-[10px] leading-none ${
                        isHovered ? 'font-bold text-accent' : 'text-slate-400'
                      }`}
                    >
                      {total}
                    </span>

                    <div
                      className="flex w-full items-end justify-center"
                      style={{ height: `${PLOT_HEIGHT_PX}px` }}
                    >
                      <div
                        className={`flex w-full max-w-[28px] flex-col-reverse overflow-hidden rounded-t-md transition-all duration-500 ${
                          isHovered ? 'ring-1 ring-accent shadow-glow-sm' : 'opacity-90 group-hover:opacity-100'
                        }`}
                        style={{ height: `${px}px` }}
                      >
                        {stackSum > 0 ? (
                          STACK_KEYS.map((key) => {
                            const count = item[key] ?? 0
                            if (!count) return null
                            const segPct = (count / stackSum) * 100
                            return (
                              <span
                                key={key}
                                className={`block w-full ${CATEGORY_COLORS[key].segment}`}
                                style={{ height: `${segPct}%` }}
                              />
                            )
                          })
                        ) : (
                          <span className="block h-full w-full bg-accent" />
                        )}
                      </div>
                    </div>

                    <span className="mt-1.5 truncate font-mono text-[9.5px] leading-none text-slate-400">
                      {item.month.slice(2)}
                    </span>
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Legenda segmen */}
      <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-slate-400">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-400" /> VEN</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" /> Gempa</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Gerakan Tanah</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-400" /> VONA</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violet-400" /> Laporan Khusus</span>
        {hasExtremeOutlier ? (
          <span className="ml-auto text-[10px] text-slate-500">
            * Skala Log aktif otomatis agar bulan bernilai kecil tetap terbaca di samping lonjakan {maxTotal} catatan
          </span>
        ) : null}
      </div>
    </div>
  )
}
