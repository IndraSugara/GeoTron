import useOnlineStatus from '../../hooks/useOnlineStatus.js'

export default function ConnectionBadge() {
  const online = useOnlineStatus()
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-[10.5px] font-semibold ring-1 ${
        online
          ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25'
          : 'bg-amber-500/10 text-amber-300 ring-amber-400/25'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          online ? 'animate-pulse-glow bg-emerald-400' : 'bg-amber-400'
        }`}
        aria-hidden="true"
      />
      {online ? 'Online' : 'Offline'}
    </span>
  )
}
