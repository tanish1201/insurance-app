/** Inline stroke icons used by the buy flow (advisor, cart, checkout, policies). */
export const ICONS = {
  family: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z",
  rupee: "M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 0-10",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  x: "M18 6 6 18M6 6l12 12",
  send: "M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z",
  refresh: "M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.3L3 16M3 21v-5h5",
  arrow: "M5 12h14M13 5l7 7-7 7",
  alert: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
} as const;

export function Icon({ name, className = "h-5 w-5" }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg aria-hidden className={`shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Round "AI" avatar mark for assistant messages. */
export function AiAvatar() {
  return (
    <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z" />
      </svg>
    </span>
  );
}

/** Green circle + tick that draws itself in; static under prefers-reduced-motion. */
export function SuccessCheck({ className = "h-16 w-16" }: { className?: string }) {
  return (
    <>
      <style>{`
        @keyframes buy-draw { to { stroke-dashoffset: 0; } }
        .buy-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: buy-draw .6s ease-out forwards; }
        .buy-draw-2 { animation-delay: .45s; animation-duration: .4s; }
        @media (prefers-reduced-motion: reduce) { .buy-draw { animation: none; stroke-dashoffset: 0; } }
      `}</style>
      <svg aria-hidden className={`text-success ${className}`} viewBox="0 0 52 52" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <circle className="buy-draw" pathLength={1} cx="26" cy="26" r="23" />
        <path className="buy-draw buy-draw-2" pathLength={1} d="M15 27l7 7 15-16" />
      </svg>
    </>
  );
}
