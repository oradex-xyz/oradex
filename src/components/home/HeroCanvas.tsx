"use client";

import { useRef } from "react";
import { useCanvasLoop } from "@/components/motion/useCanvasLoop";

/*
 * Hero motion (reference: a band of thin green lines flowing in from the right and breaking into drifting dots on the left).
 * Here the lines are three families of price lines: oracle (green), pool (white) and feed (grey). Each wanders like a price on
 * the right and the three families draw together toward the left, where they dissolve into particles: many sources, one
 * reading. Drawn on a 2D canvas, paused offscreen and in hidden tabs, one still frame under reduced motion.
 */

type Line = { fam: number; y0: number; a1: number; a2: number; f1: number; f2: number; p1: number; p2: number; s: number; alpha: number };
type Dot = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; fam: number };

const COLORS = ["204,255,0", "245,246,243", "140,150,140"];

export function HeroCanvas() {
  const lines = useRef<Line[]>([]);
  const dots = useRef<Dot[]>([]);
  const last = useRef(0);

  const ref = useCanvasLoop(
    (_ctx, w, h) => {
      const rnd = mulberry(7);
      const per = w < 700 ? 9 : 18;
      const out: Line[] = [];
      for (let fam = 0; fam < 3; fam++) {
        for (let i = 0; i < per; i++) {
          const band = (fam + (i + 0.5) / per) / 3; // three stacked bands on the right
          out.push({
            fam,
            y0: h * (0.06 + band * 0.88),
            a1: 6 + rnd() * 14,
            a2: 3 + rnd() * 8,
            f1: 0.0022 + rnd() * 0.002,
            f2: 0.007 + rnd() * 0.005,
            p1: rnd() * Math.PI * 2,
            p2: rnd() * Math.PI * 2,
            s: 0.18 + rnd() * 0.22,
            alpha: fam === 0 ? 0.35 + rnd() * 0.45 : fam === 1 ? 0.12 + rnd() * 0.25 : 0.12 + rnd() * 0.2,
          });
        }
      }
      lines.current = out;
      // seed the particle field so the still frame (reduced motion) already shows it
      const seed: Dot[] = [];
      for (let i = 0; i < (w < 700 ? 70 : 160); i++) seed.push(spawn(w, h, rnd, out, rnd() * 0.9));
      dots.current = seed;
    },
    (ctx, t, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const meet = h * 0.52; // where the three families draw together
      const x0 = w * (w < 700 ? 0.12 : 0.22); // left end of the lines, where they turn into dots
      const step = w < 700 ? 6 : 8;
      for (const l of lines.current) {
        ctx.beginPath();
        for (let x = w; x >= x0; x -= step) {
          const k = (x - x0) / (w - x0); // 1 at the right edge, 0 at the left end
          const pull = 1 - Math.pow(k, 1.6); // how far the line has drawn toward the meeting line
          const wave = Math.sin(x * l.f1 + t * l.s + l.p1) * l.a1 + Math.sin(x * l.f2 - t * l.s * 1.7 + l.p2) * l.a2;
          const y = l.y0 + (meet - l.y0) * pull * 0.72 + wave * (0.35 + 0.65 * k);
          if (x === w) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        const g = ctx.createLinearGradient(x0, 0, w, 0);
        g.addColorStop(0, `rgba(${COLORS[l.fam]},0)`);
        g.addColorStop(0.25, `rgba(${COLORS[l.fam]},${l.alpha})`);
        g.addColorStop(1, `rgba(${COLORS[l.fam]},${l.alpha * 0.8})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = l.fam === 0 ? 1 : 0.8;
        ctx.stroke();
      }
      // particles: born at the left end of a line, drifting left and outward, fading
      const dt = last.current ? Math.min(0.05, t - last.current) : 0.016;
      last.current = t;
      const rnd = Math.random;
      const list = dots.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const d = list[i];
        d.life += dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.life > d.max || d.x < -10) {
          list[i] = spawn(w, h, rnd, lines.current, 0);
          continue;
        }
        const f = d.life / d.max;
        const a = Math.sin(Math.PI * f) * (d.fam === 0 ? 0.85 : 0.45);
        ctx.fillStyle = `rgba(${COLORS[d.fam]},${a})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  );
  return <canvas ref={ref} aria-hidden="true" data-testid="hero-canvas" />;
}

function spawn(w: number, h: number, rnd: () => number, lines: Line[], aged: number): Dot {
  const x0 = w * (w < 700 ? 0.12 : 0.22);
  const l = lines[Math.floor(rnd() * lines.length)] ?? { y0: h / 2, fam: 0 };
  const meet = h * 0.52;
  const y = l.y0 + (meet - l.y0) * 0.72;
  const max = 3 + rnd() * 5;
  const d: Dot = { x: x0 + rnd() * 30, y: y + (rnd() - 0.5) * 20, vx: -(10 + rnd() * 34), vy: (y - meet) * 0.06 * rnd() + (rnd() - 0.5) * 10, r: 0.8 + rnd() * 1.8, life: 0, max, fam: l.fam };
  if (aged > 0) {
    d.life = aged * max;
    d.x += d.vx * d.life;
    d.y += d.vy * d.life;
  }
  return d;
}

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
