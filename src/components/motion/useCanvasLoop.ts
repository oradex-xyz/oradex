"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/*
 * Runs `draw(t)` on a canvas every frame while the canvas is on screen and the tab is visible; draws a single still frame
 * under prefers-reduced-motion. `setup` is called on mount and on every resize with the CSS size and the device pixel ratio.
 */
export function useCanvasLoop(setup: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, draw: (ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => void, stillAt = 1.2) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fns = useRef({ setup, draw });
  useLayoutEffect(() => {
    fns.current = { setup, draw };
  });
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = false;
    const t0 = performance.now();
    const size = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = r.width;
      h = r.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fns.current.setup(ctx, w, h);
      if (reduce || !visible) fns.current.draw(ctx, stillAt, w, h);
    };
    const frame = (now: number) => {
      fns.current.draw(ctx, (now - t0) / 1000, w, h);
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (reduce || raf || !visible || document.hidden) return;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    size();
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
      else stop();
    });
    io.observe(canvas);
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [stillAt]);
  return ref;
}
