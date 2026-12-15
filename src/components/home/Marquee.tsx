"use client";

import { useState } from "react";

export type Tick = { symbol: string; price: string; hours: string | null };

/*
 * Ticker band (reference: a dark logo marquee, 40 s linear loop, paused on hover, with a pause button). Ours: the stocks the
 * board watches with the price their Chainlink feed reports right now. Text only; no logos.
 */
export function Marquee({ items }: { items: Tick[] }) {
  const [paused, setPaused] = useState(false);
  if (!items.length) return null;
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {items.map((t) => (
        <li key={t.symbol} className="flex items-baseline gap-3 px-9 py-12 whitespace-nowrap">
          <span className="font-[family-name:var(--font-display)] text-[28px] font-semibold tracking-[-0.04em]">{t.symbol}</span>
          <span className="ox-mono text-[15px] text-muted">{t.price}</span>
          {t.hours ? <span className="ox-label text-[10px]">{t.hours}</span> : null}
        </li>
      ))}
    </ul>
  );
  return (
    <section className={`ox-marquee ${paused ? "paused" : ""}`} aria-label="Stock feeds the board watches" data-testid="marquee">
      <div className="ox-marquee-track">
        {row(false)}
        {row(true)}
      </div>
      <button type="button" onClick={() => setPaused((p) => !p)} className="absolute bottom-3 right-4 font-mono text-[11px] uppercase tracking-[0.08em] text-faint hover:text-lime" aria-pressed={paused}>
        {paused ? "Play" : "Pause"}
      </button>
    </section>
  );
}
