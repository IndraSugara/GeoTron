export function Card({ className = '', children, ...rest }) {
  return (
    <section className={`panel ${className}`} {...rest}>
      {children}
    </section>
  )
}

export function CardHeader({ title, description, actions = null, icon = null }) {
  return (
    <header className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        {icon ? (
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-accent ring-1 ring-white/10">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold tracking-tight text-slate-100">{title}</h2>
          {description ? (
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </header>
  )
}
