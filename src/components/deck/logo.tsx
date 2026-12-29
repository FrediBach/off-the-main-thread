/** The thread, and the work that was taken off it. `public/favicon.svg` is the same mark on a display. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 22" className={className} aria-hidden="true">
      <path d="M0 17h28v5H0z" fill="currentColor" />
      <circle cx="19" cy="7" r="7" className="fill-needle" />
    </svg>
  )
}
