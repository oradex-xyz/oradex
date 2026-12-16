/* Display helpers. Prices arrive as 8-decimal integer strings and are formatted without floating-point drift. */

export function usd8(p: string | bigint | null | undefined, digits = 2): string {
  if (p === null || p === undefined) return "—";
  const v = BigInt(p);
  const scale = 10n ** BigInt(8 - digits);
  const r = (v + scale / 2n) / scale;
  const whole = r / 10n ** BigInt(digits);
  const frac = (r % 10n ** BigInt(digits)).toString().padStart(digits, "0");
  return `$${whole.toLocaleString("en-US")}${digits ? `.${frac}` : ""}`;
}

export const num8 = (p: string | bigint) => Number(BigInt(p)) / 1e8;

export function bps(b: number | null | undefined): string {
  if (b === null || b === undefined || !Number.isFinite(b)) return "—";
  const pct = b / 100;
  const s = Math.abs(pct) < 0.01 && pct !== 0 ? pct.toFixed(3) : pct.toFixed(2);
  return `${pct > 0 ? "+" : ""}${s}%`;
}

export function age(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return "—";
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h`;
}

export function utc(t: number | null | undefined): string {
  if (!t) return "—";
  return new Date(t * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export function ethFromWei(wei: string | bigint | null | undefined, digits = 6): string {
  if (wei === null || wei === undefined) return "—";
  const v = BigInt(wei);
  const whole = v / 10n ** 18n;
  const frac = (v % 10n ** 18n).toString().padStart(18, "0").slice(0, digits).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

export const short = (h: string | null | undefined, a = 6, b = 4) => (!h ? "—" : h.length <= a + b + 2 ? h : `${h.slice(0, a)}…${h.slice(-b)}`);

/** A USD price with sensible precision: 2 decimals above $1, 4 below. */
export function usd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const d = Math.abs(n) >= 1 ? 2 : 4;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}

/** A large USD amount, short: $1.2M, $45.6K, $812. */
export function usdShort(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `$${(n / 1e3).toFixed(1)}K`;
  if (a >= 1) return `$${n.toFixed(0)}`;
  if (a === 0) return "$0";
  return "< $1";
}

/** A signed percentage: +0.42%, -5.10%, 0.00%. */
export function pct(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const r = Number(n.toFixed(digits));
  return `${r > 0 ? "+" : ""}${r.toFixed(digits)}%`;
}

/** Board note for lending markets created after the market-list snapshot, singular or plural by count. */
export function newMarketsNote(n: number): string {
  return n === 1
    ? "1 lending market created since the snapshot is not listed yet"
    : `${n.toLocaleString("en-US")} lending markets created since the snapshot are not listed yet`;
}
