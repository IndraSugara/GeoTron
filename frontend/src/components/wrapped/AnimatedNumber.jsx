import { useEffect, useState } from 'react'

export default function AnimatedNumber({
  value,
  duration = 900,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}) {
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    const target = Number(value)
    if (!Number.isFinite(target)) {
      return undefined
    }
    const startTime = performance.now()
    let rafId = null

    const tick = (now) => {
      const progress = Math.min((now - startTime) / duration, 1)
      const eased = 1 - (1 - progress) ** 3
      setDisplay(target * eased)
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
    }
  }, [value, duration])

  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return <span className={className}>-</span>
  }

  const formatted = Number(display).toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })

  return (
    <span className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  )
}
