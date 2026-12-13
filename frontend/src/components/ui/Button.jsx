const VARIANTS = {
  primary:
    'bg-gradient-to-b from-accent to-cyan-400 text-slate-950 font-semibold shadow-glow-sm hover:shadow-glow-md hover:brightness-105 focus-visible:outline-accent',
  secondary:
    'border border-white/10 bg-white/[0.04] text-slate-200 hover:border-accent/40 hover:text-accent focus-visible:outline-accent',
  ghost:
    'bg-transparent text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 focus-visible:outline-accent',
  danger:
    'border border-rose-500/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25 hover:text-white focus-visible:outline-rose-400',
}

const SIZES = {
  sm: 'h-8 px-3 text-[11.5px]',
  md: 'h-10 px-4 text-[13px]',
}

export default function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  className = '',
  onClick,
  children,
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-lg transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    >
      {children}
    </button>
  )
}
