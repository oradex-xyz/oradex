"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type TabItem = { title: string; body: string; href: string; cta: string; panel: React.ReactNode };

/*
 * Pinned tabs (reference: a 300vh section whose inner block sticks; the scroll position picks the open tab, the open tab shows
 * its text and a full-width "Learn more" bar, the right panel changes with a fade, a dot field behind). Clicking a tab opens it
 * too. Below 1024 px the section is not pinned and works by click only.
 */
export function Tabs({ items }: { items: TabItem[] }) {
  const [on, setOn] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let raf = 0;
    const pick = () => {
      if (innerWidth < 1024) return;
      const r = el.getBoundingClientRect();
      const span = r.height - innerHeight;
      if (span <= 0) return;
      const f = Math.min(0.999, Math.max(0, -r.top / span));
      setOn(Math.floor(f * items.length));
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(pick);
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, [items.length]);
  return (
    <div ref={root} className="ox-pin">
      <div className="ox-pin-inner">
        <div className="ox-wrap grid w-full gap-10 py-8 lg:grid-cols-[1fr_1fr] lg:gap-14">
          <div role="tablist" aria-orientation="vertical" className="grid content-start gap-2">
            {items.map((t, i) => (
              <div key={t.title}>
                <button type="button" role="tab" id={`tab-${i}`} aria-selected={on === i} aria-controls="tab-panel" className="ox-tab" onClick={() => setOn(i)}>
                  {t.title}
                </button>
                <div className={`ox-tabbody ${on === i ? "open" : ""}`}>
                  <div>
                    <p className="ox-body max-w-[610px] pb-6 pt-2">{t.body}</p>
                    <Link href={t.href} className="ox-btn mb-6 w-full justify-between">
                      {t.cta} <span className="arr">↗</span>
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${on}`} className="ox-panel ox-dots grid min-h-[420px] place-items-center p-6 lg:min-h-[560px] lg:p-10">
            <div key={on} className="ox-fadein w-full max-w-[560px]">
              {items[on].panel}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
