import { useId } from "react";

/*
 * The ORADEX mark (the project's own logo: a square frame around four slanted bars), from public/brand/oradex-mark.webp.
 * The file is single colour, so it is used as an alpha mask over a currentColor fill: the mark follows the text colour
 * (lime, white or black) like the rest of the type. An <svg>, so it also works inside the home diagram's SVG.
 * The favicon, icons and share image are made from the same files by scripts/make-assets.mjs.
 */
export const MARK_SRC = "/brand/oradex-mark.webp";

export function Mark({ size = 24, className = "" }: { size?: number; className?: string }) {
  const id = `ox-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24" style={{ maskType: "alpha" }}>
        <image href={MARK_SRC} x="1.5" y="1.5" width="21" height="21" />
      </mask>
      <rect width="24" height="24" fill="currentColor" mask={`url(#${id})`} />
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
