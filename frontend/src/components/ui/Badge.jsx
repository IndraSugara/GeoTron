const TONES = {
  neutral: 'bg-white/[0.06] text-slate-300 ring-1 ring-white/10',
  info: 'bg-cyan-500/10 text-cyan-300 ring-1 ring-cyan-400/30',
  success: 'bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-400/30',
  warning: 'bg-amber-500/10 text-amber-300 ring-1 ring-amber-400/30',
  danger: 'bg-rose-500/10 text-rose-300 ring-1 ring-rose-400/30',
  eruption: 'bg-rose-500/12 text-rose-300 ring-1 ring-rose-400/30',
  quake: 'bg-amber-500/12 text-amber-300 ring-1 ring-amber-400/30',
  landslide: 'bg-emerald-500/12 text-emerald-300 ring-1 ring-emerald-400/30',
}

export default function Badge({ tone = 'neutral', className = '', children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wide ${
        TONES[tone] ?? TONES.neutral
      } ${className}`}
    >
      {children}
    </span>
  )
}
