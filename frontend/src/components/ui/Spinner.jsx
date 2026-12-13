export default function Spinner({ className = '' }) {
  return (
    <span
      role="status"
      aria-label="Memuat"
      className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/10 border-t-accent ${className}`}
    />
  )
}
