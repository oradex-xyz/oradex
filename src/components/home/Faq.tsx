"use client";

import { useState } from "react";

export type QA = { q: string; a: string };

/*
 * FAQ (reference: dark full-width bars; the open bar is highlighted and its "+" turns into "×"; the answer opens with
 * grid-template-rows .5 s). Without JS every answer is in the HTML (the closed rows only collapse visually).
 */
export function Faq({ items }: { items: QA[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="ox-faq">
      {items.map((f, i) => {
        const on = open === i;
        return (
          <div key={f.q} className={`item ${on ? "open" : ""}`} data-reveal style={{ ["--d" as string]: Math.min(i, 4) }}>
            <h3>
              <button type="button" className="q" aria-expanded={on} aria-controls={`faq-${i}`} id={`faq-q-${i}`} onClick={() => setOpen(on ? null : i)}>
                <span>{f.q}</span>
                <span className="pm" aria-hidden="true">
                  +
                </span>
              </button>
            </h3>
            <div className="a" id={`faq-${i}`} role="region" aria-labelledby={`faq-q-${i}`}>
              <div>
                <p>{f.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
