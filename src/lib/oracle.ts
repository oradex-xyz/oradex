/*
 * Shared, side-effect-free logic for reading one lending market's three prices: the oracle the market uses, the Uniswap v3 pool
 * of the same pair, and the published Chainlink feed of the stock. The server (board, market pages) and the browser ("Read a
 * TWAP market now") build the same calls here and decode the same answers, so the two can never disagree on the arithmetic.
 *
 * Nothing here estimates intent or ranks markets. Prices are what the contracts answered, converted with the decimals read from
 * the chain. "Cost to move" is a rough estimate from the pool's liquidity, explained on /method.
 */

export type Kind = "chainlink" | "twap" | "unknown";

export type IndexedMarket = {
  id: string;
  symbol: string;
  collateral: string;
  collateralDecimals: number;
  loan: string;
  loanSymbol: string;
  loanDecimals: number;
  oracle: string;
  lltv: string;
  createdBlock: number;
  kind: Kind;
  fromFactory: boolean;
  oracleFeed: { address: string; name: string | null } | null;
  twap: { pool: string; window: number } | null;
  oracleCodeSize: number;
  feedsInCode: string[];
  pool: { address: string; fee: number | null; oracles: boolean } | null;
  feed: FeedInfo | null;
  feed247: FeedInfo | null;
};

export type FeedInfo = { address: string; name: string; heartbeat: number; deviation: number; hours: string; description: string | null; decimals: number };

export type Call = { to: string; data: string };
export type Exec = (calls: Call[]) => Promise<(string | null)[]>;

export const SEL = {
  market: "0x5c60e39a",
  price: "0xa035b1fe",
  latestRoundData: "0xfeaf968c",
  getRoundData: "0x9a6fc8f5",
  slot0: "0x3850c7bd",
  liquidity: "0x1a686502",
  observe: "0x883bdbfd",
  token0: "0x0dfe1681",
  tickSpacing: "0xd0c93a7c",
  fee: "0xddca3f43",
  tickBitmap: "0x5339c296",
  ticks: "0xf30dba93",
  decimals: "0x313ce567",
} as const;

const HEX = /^0x[0-9a-fA-F]*$/;
const word = (n: bigint | number) => (BigInt(n) & ((1n << 256n) - 1n)).toString(16).padStart(64, "0");
const signedWord = (n: bigint | number) => word(BigInt(n) < 0n ? (1n << 256n) + BigInt(n) : BigInt(n));

/** n-th 32-byte word of an answer, or null when it is shorter or not hex. */
export function wordAt(hex: string | null | undefined, n: number): bigint | null {
  if (!hex || !HEX.test(hex) || hex.length < 2 + 64 * (n + 1)) return null;
  return BigInt(`0x${hex.slice(2 + 64 * n, 2 + 64 * (n + 1))}`);
}
export function intAt(hex: string | null | undefined, n: number): bigint | null {
  const w = wordAt(hex, n);
  if (w === null) return null;
  return w >= 1n << 255n ? w - (1n << 256n) : w;
}

/** observe(uint32[] secondsAgos) call data. */
export function observeData(secondsAgos: number[]): string {
  return SEL.observe + word(32) + word(secondsAgos.length) + secondsAgos.map((s) => word(s)).join("");
}
/** Decodes observe(): tick cumulatives and seconds-per-liquidity cumulatives. */
export function decodeObserve(hex: string | null | undefined, n: number): { ticks: bigint[]; spl: bigint[] } | null {
  if (!hex || !HEX.test(hex)) return null;
  const off0 = wordAt(hex, 0);
  const off1 = wordAt(hex, 1);
  if (off0 === null || off1 === null) return null;
  const a = Number(off0) / 32;
  const b = Number(off1) / 32;
  if (wordAt(hex, a) !== BigInt(n) || wordAt(hex, b) !== BigInt(n)) return null;
  const ticks: bigint[] = [];
  const spl: bigint[] = [];
  for (let i = 0; i < n; i++) {
    const t = intAt(hex, a + 1 + i);
    const s = wordAt(hex, b + 1 + i);
    if (t === null || s === null) return null;
    ticks.push(t);
    spl.push(s);
  }
  return { ticks, spl };
}

/** Arithmetic mean tick between two cumulatives taken `seconds` apart, rounded toward negative infinity (Uniswap's rule). */
export function meanTick(older: bigint, newer: bigint, seconds: number): number {
  const delta = newer - older;
  const w = BigInt(seconds);
  let m = delta / w;
  if (delta < 0n && delta % w !== 0n) m -= 1n;
  return Number(m);
}

/** Harmonic mean in-range liquidity between two seconds-per-liquidity cumulatives (Uniswap's OracleLibrary formula). */
export function harmonicLiquidity(older: bigint, newer: bigint, seconds: number): bigint | null {
  const d = newer - older;
  if (d <= 0n) return null;
  return (BigInt(seconds) * ((1n << 160n) - 1n)) / (d << 32n);
}

// ---------------------------------------------------------------------------------------------------------------------------
// Prices. Every price is "loan tokens per one collateral token" (human units) unless named USD.
// ---------------------------------------------------------------------------------------------------------------------------

/** Morpho oracle price (scale 1e36, adjusted for decimals) to loan tokens per collateral token. */
export function oracleToLoanPerCollateral(price: bigint, collateralDecimals: number, loanDecimals: number): number {
  // price * 10^colDec / 1e36 = loan raw per collateral token; / 10^loanDec = human
  return Number(price) / 10 ** (36 - collateralDecimals + loanDecimals);
}

/** token1-per-token0 raw price from a tick. */
export const tickToRaw = (tick: number) => Math.pow(1.0001, tick);
/** token1-per-token0 raw price from sqrtPriceX96. */
export function sqrtToRaw(sqrtPriceX96: bigint): number {
  const s = Number(sqrtPriceX96) / 2 ** 96;
  return s * s;
}

/** Raw token1/token0 price to loan per collateral (human), given which side the collateral is on. */
export function rawToLoanPerCollateral(raw: number, collateralIsToken0: boolean, collateralDecimals: number, loanDecimals: number): number {
  const perCollRaw = collateralIsToken0 ? raw : 1 / raw;
  return perCollRaw * 10 ** (collateralDecimals - loanDecimals);
}

/** Relative difference of a from b, in percent (a - b) / b. null when either is missing. */
export function pctDiff(a: number | null, b: number | null): number | null {
  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  return ((a - b) / b) * 100;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Cost to move a pool price, walking initialized ticks (Uniswap v3 swap math without fees, then the fee added on the input).
// ---------------------------------------------------------------------------------------------------------------------------

export type TickNet = { tick: number; liquidityNet: bigint };

const sqrtAtTick = (t: number) => Math.pow(1.0001, t / 2);

/**
 * Raw input needed to move the pool price by `pct` (e.g. 10 = +10%, -10 = -10%) from (sqrtP, tick, L), crossing the given
 * initialized ticks. Up = token1 in (price of token0 in token1 rises); down = token0 in. Returns the raw amount of the input
 * token and whether the pool's liquidity ran out before the target (then the amount is the total up to that point).
 */
export function costToMove(opts: { sqrtPriceX96: bigint; tick: number; liquidity: bigint; ticks: TickNet[]; pct: number; feePips: number }): { amountIn: number; token: 0 | 1; exhausted: boolean } {
  const up = opts.pct > 0;
  let s = Number(opts.sqrtPriceX96) / 2 ** 96;
  const target = s * Math.sqrt(1 + opts.pct / 100);
  let L = Number(opts.liquidity);
  let amount = 0;
  const sorted = [...opts.ticks].sort((a, b) => a.tick - b.tick);
  const path = up ? sorted.filter((t) => t.tick > opts.tick) : sorted.filter((t) => t.tick <= opts.tick).reverse();
  let exhausted = false;
  for (let i = 0; ; i++) {
    const next = path[i];
    const edge = next ? sqrtAtTick(next.tick) : up ? Infinity : 0;
    const stop = up ? Math.min(edge, target) : Math.max(edge, target);
    if (L > 0) amount += up ? L * (stop - s) : L * (1 / stop - 1 / s);
    else if (up ? stop < target : stop > target) {
      // no liquidity in this stretch: the price jumps across it for free
    }
    s = stop;
    if (up ? s >= target : s <= target) break;
    if (!next) {
      exhausted = true;
      break;
    }
    const net = Number(next.liquidityNet);
    L = up ? L + net : L - net;
    if (L < 0) L = 0;
  }
  const gross = amount / (1 - opts.feePips / 1_000_000);
  return { amountIn: gross, token: up ? 1 : 0, exhausted };
}

/** tickBitmap word positions covering `pct` percent either side of `tick`. */
export function bitmapWords(tick: number, spacing: number, pct: number): number[] {
  const span = Math.ceil(Math.log(1 + pct / 100) / Math.log(1.0001)) + spacing;
  const lo = Math.floor(Math.floor((tick - span) / spacing) / 256);
  const hi = Math.floor(Math.floor((tick + span) / spacing) / 256);
  const out: number[] = [];
  for (let w = lo; w <= hi; w++) out.push(w);
  return out;
}

/** Initialized ticks in one bitmap word. */
export function ticksInWord(wordPos: number, bitmap: bigint, spacing: number): number[] {
  const out: number[] = [];
  for (let bit = 0; bit < 256; bit++) if ((bitmap >> BigInt(bit)) & 1n) out.push((wordPos * 256 + bit) * spacing);
  return out;
}

export const tickBitmapCall = (pool: string, wordPos: number): Call => ({ to: pool, data: SEL.tickBitmap + signedWord(wordPos) });
export const ticksCall = (pool: string, tick: number): Call => ({ to: pool, data: SEL.ticks + signedWord(tick) });
export const getRoundDataCall = (feed: string, roundId: bigint): Call => ({ to: feed, data: SEL.getRoundData + word(roundId) });

// ---------------------------------------------------------------------------------------------------------------------------
// One market, live.
// ---------------------------------------------------------------------------------------------------------------------------

export type FeedRead = { answer: bigint; updatedAt: number; roundId: bigint } | null;

export function decodeRound(hex: string | null | undefined): FeedRead {
  const r = wordAt(hex, 0);
  const a = intAt(hex, 1);
  const u = wordAt(hex, 3);
  if (r === null || a === null || u === null) return null;
  return { roundId: r, answer: a, updatedAt: Number(u) };
}

export type LiveMarket = {
  id: string;
  supply: string | null;
  borrow: string | null;
  oracleRaw: string | null;
  oracle: number | null; // loan per collateral
  oracleUsd: number | null;
  feedUsd: number | null;
  feedUpdatedAt: number | null;
  feedAge: number | null;
  poolSpot: number | null; // loan per collateral
  poolTwap: number | null; // loan per collateral over the window below
  poolTwapUsd: number | null;
  poolSpotUsd: number | null;
  twapWindow: number;
  poolLiquidity: string | null;
  harmonicLiquidity: string | null;
  loanUsd: number | null;
  supplyUsd: number | null;
  borrowUsd: number | null;
  oracleVsFeed: number | null;
  poolVsFeed: number | null;
  oracleVsPool: number | null;
  status: Status;
  reasons: string[];
};

export type Status = "green" | "amber" | "red" | "grey";

/** Calls for one market, in a fixed order: market(), price(), feed latest, slot0, liquidity, token0, observe([w, 0]). */
export function marketCalls(m: IndexedMarket, morpho: string): Call[] {
  const pool = m.pool?.address;
  const w = m.twap?.window ?? 1800;
  return [
    { to: morpho, data: SEL.market + m.id.replace(/^0x/, "") },
    { to: m.oracle, data: SEL.price },
    m.feed ? { to: m.feed.address, data: SEL.latestRoundData } : { to: m.oracle, data: SEL.price },
    pool ? { to: pool, data: SEL.slot0 } : { to: m.oracle, data: SEL.price },
    pool ? { to: pool, data: SEL.liquidity } : { to: m.oracle, data: SEL.price },
    pool ? { to: pool, data: SEL.token0 } : { to: m.oracle, data: SEL.price },
    pool ? { to: pool, data: observeData([w, 0]) } : { to: m.oracle, data: SEL.price },
  ];
}
export const CALLS_PER_MARKET = 7;

/** Status rules, written out on /method. A green market is not a safety rating. */
export function statusOf(m: IndexedMarket, x: Omit<LiveMarket, "status" | "reasons">, now: number, costUpUsd?: number | null): { status: Status; reasons: string[] } {
  const reasons: string[] = [];
  let level = 0; // 0 green, 1 amber, 2 red
  const raise = (l: number, why: string) => {
    level = Math.max(level, l);
    reasons.push(why);
  };
  if (x.oracleRaw === null) raise(2, "The oracle's price() reverted or did not answer.");
  if (!m.feed) raise(1, "No published Chainlink feed for this stock, so there is no reference price.");
  if (m.kind === "unknown") raise(1, "The oracle's source could not be classified from its public getters.");
  const dev = x.oracleVsFeed;
  if (dev !== null) {
    if (Math.abs(dev) >= 5) raise(2, `Oracle and reference feed differ by ${dev.toFixed(2)}%.`);
    else if (Math.abs(dev) >= 1) raise(1, `Oracle and reference feed differ by ${dev.toFixed(2)}%.`);
  }
  if (m.feed && x.feedUpdatedAt !== null && now - x.feedUpdatedAt > m.feed.heartbeat + 3600) raise(1, "The reference feed has not updated within its heartbeat (a 24/5 feed pauses while the US market is closed).");
  if (m.kind === "twap" && costUpUsd !== undefined && costUpUsd !== null && x.supplyUsd !== null && costUpUsd < x.supplyUsd)
    raise(2, "Moving the pool 10% is estimated to cost less than the market's supplied assets.");
  if (x.oracleRaw !== null && x.supply === "0") reasons.push("No supply in this market right now.");
  const status: Status = x.oracleRaw === null && !m.feed ? "red" : (["green", "amber", "red"] as const)[level];
  return { status, reasons };
}

/** Decodes the answers of marketCalls() into a LiveMarket. `loanUsd` comes from the loan token's Chainlink feed. */
export function decodeMarket(m: IndexedMarket, a: (string | null)[], loanUsd: number | null, now: number): Omit<LiveMarket, "status" | "reasons"> {
  const supply = wordAt(a[0], 0);
  const borrow = wordAt(a[0], 2);
  const created = wordAt(a[0], 4);
  const priceRaw = wordAt(a[1], 0);
  const feed = m.feed ? decodeRound(a[2]) : null;
  const pool = m.pool?.address ?? null;
  const sqrtP = pool ? wordAt(a[3], 0) : null;
  const liq = pool ? wordAt(a[4], 0) : null;
  const t0 = pool ? wordAt(a[5], 0) : null;
  const w = m.twap?.window ?? 1800;
  const obs = pool ? decodeObserve(a[6], 2) : null;
  const collIs0 = t0 !== null ? `0x${t0.toString(16).padStart(40, "0")}` === m.collateral.toLowerCase() : true;
  const oracle = priceRaw !== null && priceRaw > 0n ? oracleToLoanPerCollateral(priceRaw, m.collateralDecimals, m.loanDecimals) : null;
  const poolSpot = sqrtP !== null && sqrtP > 0n ? rawToLoanPerCollateral(sqrtToRaw(sqrtP), collIs0, m.collateralDecimals, m.loanDecimals) : null;
  const poolTwap = obs ? rawToLoanPerCollateral(tickToRaw(meanTick(obs.ticks[0], obs.ticks[1], w)), collIs0, m.collateralDecimals, m.loanDecimals) : null;
  const h = obs ? harmonicLiquidity(obs.spl[0], obs.spl[1], w) : null;
  const feedUsd = feed && m.feed ? Number(feed.answer) / 10 ** m.feed.decimals : null;
  const usd = (v: number | null) => (v !== null && loanUsd !== null ? v * loanUsd : null);
  const toUsd = (raw: bigint | null) => (raw !== null && loanUsd !== null ? (Number(raw) / 10 ** m.loanDecimals) * loanUsd : null);
  const oracleUsd = usd(oracle);
  const poolTwapUsd = usd(poolTwap);
  return {
    id: m.id,
    supply: created === null || created === 0n ? null : (supply ?? 0n).toString(),
    borrow: created === null || created === 0n ? null : (borrow ?? 0n).toString(),
    oracleRaw: priceRaw === null ? null : priceRaw.toString(),
    oracle,
    oracleUsd,
    feedUsd,
    feedUpdatedAt: feed?.updatedAt ?? null,
    feedAge: feed ? Math.max(0, now - feed.updatedAt) : null,
    poolSpot,
    poolTwap,
    poolTwapUsd,
    poolSpotUsd: usd(poolSpot),
    twapWindow: w,
    poolLiquidity: liq === null ? null : liq.toString(),
    harmonicLiquidity: h === null ? null : h.toString(),
    loanUsd,
    supplyUsd: toUsd(supply),
    borrowUsd: toUsd(borrow),
    oracleVsFeed: pctDiff(oracleUsd, feedUsd),
    poolVsFeed: pctDiff(poolTwapUsd, feedUsd),
    oracleVsPool: pctDiff(oracle, poolTwap),
  };
}
