"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "@/components/site/Icons";
import { Mark } from "@/components/site/Mark";

export type Fact = { quote: string; source: string; detail: string };

/*
 * Carousel (reference: black section, bordered card, logo top-left, arrows, "01 / 04" counter, pause; advances on its own).
 * Ours: facts computed from the chain right now, each with where it was read. No quotes from people.
 */
export function Carousel({ facts }: { facts: Fact[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || facts.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      if (!document.hidden) setI((v) => (v + 1) % facts.length);
    }, 6000);
    return () => clearInterval(id);
  }, [paused, facts.length]);
  if (!facts.length) return null;
  const f = facts[i];
  const go = (d: number) => setI((v) => (v + d + facts.length) % facts.length);
  return (
    <div className="ox-quote grid gap-10 p-6 md:p-12" data-testid="carousel" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Mark size={36} className="text-lime" />
        <div className="flex items-center gap-4">
          <button type="button" className="ox-iconbtn h-10 w-10 rotate-180" aria-label="Previous fact" onClick={() => go(-1)}>
            <ArrowRight size={16} />
          </button>
          <span className="font-[family-name:var(--font-display)] text-[20px] font-bold tabular-nums" aria-live="polite">
            <span className="text-lime">{String(i + 1).padStart(2, "0")}</span>
            <span className="text-muted"> / {String(facts.length).padStart(2, "0")}</span>
          </span>
          <button type="button" className="ox-iconbtn h-10 w-10" aria-label="Next fact" onClick={() => go(1)}>
            <ArrowRight size={16} />
          </button>
          <button type="button" className="font-mono text-[11px] uppercase tracking-[0.08em] text-faint hover:text-lime" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
            {paused ? "Play" : "Pause"}
          </button>
        </div>
      </div>
      <figure key={i} className="ox-slide grid gap-8">
        <blockquote className="m-0 max-w-[1100px] font-[family-name:var(--font-display)] text-[clamp(24px,2.25vw,32px)] font-semibold leading-[1.4] tracking-[-0.03em] text-[#c9cec9]">{f.quote}</blockquote>
        <figcaption className="grid gap-1">
          <span className="text-[24px] leading-8 text-ink">{f.source}</span>
          <span className="text-[13px] text-muted">{f.detail}</span>
        </figcaption>
      </figure>
    </div>
  );
}
