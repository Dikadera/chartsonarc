export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#122d45" stroke="rgba(255,255,255,0.14)" />
      <path d="M8 21l5-6 4 3 7-9" fill="none" stroke="#acc6e9" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="8" y="22.5" width="16" height="3" rx="1.5" fill="#8dd89f" opacity=".85" />
    </svg>
  )
}
