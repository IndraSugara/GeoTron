import { useEffect, useState } from 'react'
import useOnlineStatus from '../../hooks/useOnlineStatus.js'
import { getOfflineStatus, subscribeOfflineChanges } from '../../services/offline.js'

export default function ConnectionBadge() {
  const online = useOnlineStatus()
  const [syncing, setSyncing] = useState(false)

  useEffect(() => {
    let active = true
    const check = () => {
      getOfflineStatus()
        .then((status) => {
          if (active) setSyncing(Boolean(status?.syncing))
        })
        .catch(() => {})
    }
    check()
    const unsubscribe = subscribeOfflineChanges(check)
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  if (syncing) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-pill bg-sky-500/10 px-2.5 py-1 text-[10.5px] font-semibold text-sky-300 ring-1 ring-sky-400/25">
        <span
          className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400"
          aria-hidden="true"
        />
        Menyinkronkan
      </span>
    )
  }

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
