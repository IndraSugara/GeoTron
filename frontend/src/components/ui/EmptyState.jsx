export default function EmptyState({ title, description, action = null, icon = null }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-white/10 bg-white/[0.015] px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.04] ring-1 ring-white/10">
        {icon ?? (
          <svg
            className="h-6 w-6 text-slate-600"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="1.4"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 17.25v1.007a2.25 2.25 0 0 1-1.295 2.033L6 21h12l-1.705-.71A2.25 2.25 0 0 1 15 18.257V17.25m6-9V6a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 6v.75m18 0v9a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 15.75v-9m18 0H3"
            />
          </svg>
        )}
      </div>
      <div>
        <p className="text-[13px] font-semibold text-slate-200">{title}</p>
        {description ? (
          <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-slate-500">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  )
}
