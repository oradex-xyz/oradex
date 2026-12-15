/* A small line chart of points (t, value), scaled to its own range. Server-safe SVG. */
export function Spark({ points, width = 600, height = 160, stroke = "#ccff00", fill = true }: { points: { t: number; usd: number }[]; width?: number; height?: number; stroke?: string; fill?: boolean }) {
  if (points.length < 2) return <div className="grid h-full place-items-center text-[13px] text-faint">Not enough history yet</div>;
  const ts = points.map((p) => p.t);
  const vs = points.map((p) => p.usd);
  const [t0, t1] = [Math.min(...ts), Math.max(...ts)];
  const [v0, v1] = [Math.min(...vs), Math.max(...vs)];
  const pad = (v1 - v0) * 0.15 || v0 * 0.002 || 1;
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * width;
  const y = (v: number) => height - ((v - (v0 - pad)) / (v1 - v0 + 2 * pad)) * height;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.usd).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full" preserveAspectRatio="none" aria-hidden="true">
      {fill ? <path d={`${d}L${width} ${height}L0 ${height}Z`} fill={stroke} fillOpacity="0.08" /> : null}
      <path d={d} fill="none" stroke={stroke} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
