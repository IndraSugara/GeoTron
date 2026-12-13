export default function ErrorState({
  title = 'Gagal memuat data',
  message,
  action = null,
}) {
  return (
    <div className="rounded-card border border-rose-500/25 bg-rose-500/[0.07] p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-500/15 ring-1 ring-rose-400/30">
          <svg
            className="h-4.5 w-4.5"
            style={{ height: 18, width: 18 }}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
            />
          </svg>
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-rose-100">{title}</p>
          {message ? (
            <p className="mt-1 text-[11.5px] leading-relaxed text-rose-200/70">{message}</p>
          ) : null}
          {action ? <div className="mt-3">{action}</div> : null}
        </div>
      </div>
    </div>
  )
}
