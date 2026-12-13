export default function Input({ label, id, className = '', ...props }) {
  return (
    <label className="block" htmlFor={id}>
      {label ? (
        <span className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          {label}
        </span>
      ) : null}
      <input
        id={id}
        className={`h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-[13px] text-slate-100 placeholder:text-slate-600 transition-colors focus:border-accent/50 focus:bg-white/[0.05] focus:outline-none focus:ring-1 focus:ring-accent/30 ${className}`}
        {...props}
      />
    </label>
  )
}
