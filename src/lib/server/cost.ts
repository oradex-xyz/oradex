import "server-only";
import { SEL, bitmapWords, costToMove, ticksCall, ticksInWord, tickBitmapCall, intAt, wordAt, type IndexedMarket, type LiveMarket, type TickNet } from "@/lib/oracle";
import { multicall } from "@/lib/server/chain";

export type Cost = {
  pool: string;
  pct: number;
  window: number;
  /** Swap input, in USD, that moves the collateral's pool price up / down by pct. */
  collateralUpUsd: number | null;
  collateralDownUsd: number | null;
  upExhausted: boolean;
  downExhausted: boolean;
  initializedTicks: number;
  tickSpacing: number;
  feePips: number;
  liquidity: string;
};

/**
 * Rough capital needed to move the pool price by 10% each way, walking the pool's initialized ticks (Uniswap v3 swap math, fee
 * added on the input). Holding the move for the oracle's window costs more (arbitrage pulls the price back); this number is a
 * floor of the capital involved, never an attack recipe and never a safety score.
 */
export async function costFor(m: IndexedMarket, x: Pick<LiveMarket, "loanUsd" | "feedUsd" | "poolSpotUsd">, pct = 10): Promise<Cost | null> {
  const pool = m.twap?.pool ?? m.pool?.address;
  if (!pool) return null;
  const head = await multicall([
    { to: pool, data: SEL.slot0 },
    { to: pool, data: SEL.liquidity },
    { to: pool, data: SEL.tickSpacing },
    { to: pool, data: SEL.fee },
    { to: pool, data: SEL.token0 },
  ]);
  const sqrtP = wordAt(head[0], 0);
  const tick = intAt(head[0], 1);
  const L = wordAt(head[1], 0);
  const spacing = intAt(head[2], 0);
  const fee = wordAt(head[3], 0);
  const t0 = wordAt(head[4], 0);
  if (sqrtP === null || tick === null || L === null || spacing === null || fee === null || t0 === null || spacing <= 0n) return null;
  const sp = Number(spacing);
  const words = bitmapWords(Number(tick), sp, pct + 2);
  const maps = await multicall(words.map((w) => tickBitmapCall(pool, w)));
  const inited: number[] = [];
  words.forEach((w, i) => {
    const b = wordAt(maps[i], 0);
    if (b !== null && b !== 0n) inited.push(...ticksInWord(w, b, sp));
  });
  const nets = inited.length ? await multicall(inited.map((t) => ticksCall(pool, t))) : [];
  const ticks: TickNet[] = [];
  inited.forEach((t, i) => {
    const net = intAt(nets[i], 1);
    if (net !== null) ticks.push({ tick: t, liquidityNet: net });
  });
  const up = costToMove({ sqrtPriceX96: sqrtP, tick: Number(tick), liquidity: L, ticks, pct, feePips: Number(fee) });
  const down = costToMove({ sqrtPriceX96: sqrtP, tick: Number(tick), liquidity: L, ticks, pct: -pct, feePips: Number(fee) });
  const collIs0 = `0x${t0.toString(16).padStart(40, "0")}` === m.collateral.toLowerCase();
  // USD per raw unit of each token: the loan token from its Chainlink feed, the collateral from the stock feed (or the pool).
  const collUsd = x.feedUsd ?? x.poolSpotUsd;
  const usdPerRaw = (token: 0 | 1) => {
    const isColl = (token === 0) === collIs0;
    if (isColl) return collUsd === null ? null : collUsd / 10 ** m.collateralDecimals;
    return x.loanUsd === null ? null : x.loanUsd / 10 ** m.loanDecimals;
  };
  const inUsd = (r: { amountIn: number; token: 0 | 1 }) => {
    const u = usdPerRaw(r.token);
    return u === null ? null : r.amountIn * u;
  };
  // Raw price is token1 per token0: "up" raises token0's price. When the collateral is token1, the directions swap.
  const [cu, cd] = collIs0 ? [up, down] : [down, up];
  return {
    pool,
    pct,
    window: m.twap?.window ?? 1800,
    collateralUpUsd: inUsd(cu),
    collateralDownUsd: inUsd(cd),
    upExhausted: cu.exhausted,
    downExhausted: cd.exhausted,
    initializedTicks: ticks.length,
    tickSpacing: sp,
    feePips: Number(fee),
    liquidity: L.toString(),
  };
}
