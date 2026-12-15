import type { Point } from "@/lib/server/market";

const W = 1200;
const H = 360;
const PAD = { l: 8, r: 84, t: 16, b: 28 };

/*
 * The three prices of one market over the last 24 hours: the pool's hourly average (green line), the reference feed's rounds
 * (white steps) and the oracle (grey dots: recorded readings plus the live value). Server-rendered SVG, no script.
 */
export function PriceChart({ pool, feed, oracle, now }: { pool: Point[]; feed: Point[]; oracle: Point[]; now: number }) {
  const t0 = now - 86_400;
  const inRange = (p: Point) => p.t >= t0 - 3600 && Number.isFinite(p.usd);
  const P = pool.filter(inRange);
  // a feed round older than the window still sets the level at the window's start
  const before = [...feed].filter((p) => p.t < t0).pop();
  const F = [...(before ? [{ t: t0, usd: before.usd }] : []), ...feed.filter((p) => p.t >= t0)];
  const O = oracle.filter(inRange);
  const all = [...P, ...F, ...O].map((p) => p.usd);
  if (all.length < 2) return <div className="grid h-[240px] place-items-center text-[14px] text-faint">Not enough history to draw yet.</div>;
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  const pad = (hi - lo) * 0.12 || lo * 0.003 || 1;
  lo -= pad;
  hi += pad;
  const x = (t: number) => PAD.l + ((Math.max(t0, t) - t0) / 86_400) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const line = (pts: Point[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.usd).toFixed(1)}`).join("");
  const steps = (pts: Point[]) => {
    let d = "";
    pts.forEach((p, i) => {
      d += i ? `H${x(p.t).toFixed(1)}V${y(p.usd).toFixed(1)}` : `M${x(p.t).toFixed(1)} ${y(p.usd).toFixed(1)}`;
    });
    return d + (pts.length ? `H${x(now).toFixed(1)}` : "");
  };
  const ticks = [0, 6, 12, 18, 24].map((h) => t0 + h * 3600);
  const levels = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + f * (hi - lo));
  return (
    <figure className="m-0 grid gap-3" data-testid="price-chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Oracle, pool average and reference feed over the last 24 hours">
        {levels.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#1c1f1c" />
            <text x={W - PAD.r + 8} y={y(v) + 4} className="fill-[#7b817b] font-mono text-[12px]">
              ${v.toFixed(2)}
            </text>
          </g>
        ))}
        {ticks.map((t) => (
          <text key={t} x={x(t)} y={H - 6} textAnchor={t === t0 ? "start" : t === now ? "end" : "middle"} className="fill-[#7b817b] font-mono text-[12px]">
            {new Date(t * 1000).toISOString().slice(11, 16)}
          </text>
        ))}
        {P.length > 1 ? <path d={line(P)} fill="none" stroke="#ccff00" strokeWidth="2" /> : null}
        {F.length ? <path d={steps(F)} fill="none" stroke="#f5f6f3" strokeOpacity="0.85" strokeWidth="1.5" strokeDasharray="5 4" /> : null}
        {O.map((p, i) => (
          <circle key={i} cx={x(p.t)} cy={y(p.usd)} r={i === O.length - 1 ? 5 : 3.5} fill="#9aa09a" stroke="#000" strokeWidth="1" />
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-muted">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-[2px] w-5 bg-lime" /> Pool, hourly average from observe()
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-5 border-t border-dashed border-ink" /> Reference feed rounds
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-muted" /> Oracle: recorded readings and the live value
        </span>
        <span>Times in UTC.</span>
      </figcaption>
    </figure>
  );
}
