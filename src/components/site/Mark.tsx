/*
 * The ORADEX mark, drawn for this site: three price lines (oracle, pool, feed) meeting at one point, inside a square frame.
 * Inline SVG, follows currentColor. The same paths are rendered to the favicon, icons and share image by
 * scripts/make-assets.mjs.
 */
export const MARK_PATHS = {
  frame: "M2 2h20v20H2z",
  lines: "M5 6.5C10 6.5 12 12 18 12M5 12h13M5 17.5C10 17.5 12 12 18 12",
  dot: { cx: 18.2, cy: 12, r: 2.1 },
};

export function Mark({ size = 24, className = "", framed = true }: { size?: number; className?: string; framed?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
      {framed ? <path d={MARK_PATHS.frame} fill="none" stroke="currentColor" strokeWidth="1.6" /> : null}
      <path d={MARK_PATHS.lines} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
      <circle {...MARK_PATHS.dot} fill="currentColor" />
    </svg>
  );
}

/* Mark + wordmark (DM Sans 600, like the reference's logo block). */
export function Wordmark({ size = 16 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2" style={{ fontFamily: "var(--font-display)", fontSize: size, fontWeight: 700, letterSpacing: "0.02em" }}>
      <Mark size={Math.round(size * 1.4)} />
      <span className="leading-none">ORADEX</span>
    </span>
  );
}
