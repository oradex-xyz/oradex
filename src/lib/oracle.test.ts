import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bitmapWords,
  costToMove,
  decodeMarket,
  decodeObserve,
  decodeRound,
  harmonicLiquidity,
  marketCalls,
  meanTick,
  observeData,
  oracleToLoanPerCollateral,
  pctDiff,
  rawToLoanPerCollateral,
  statusOf,
  ticksInWord,
  tickToRaw,
  CALLS_PER_MARKET,
  type IndexedMarket,
} from "./oracle";

const w = (n: bigint | number) => (BigInt.asUintN(256, BigInt(n))).toString(16).padStart(64, "0");
const near = (a: number, b: number, rel = 1e-9) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel, `${a} vs ${b}`);

test("mean tick rounds toward negative infinity, like Uniswap's library", () => {
  assert.equal(meanTick(0n, 1800n * 5n, 1800), 5);
  assert.equal(meanTick(0n, -1800n * 5n, 1800), -5);
  assert.equal(meanTick(0n, -1n, 1800), -1);
  assert.equal(meanTick(0n, 1799n, 1800), 0);
  assert.equal(meanTick(100n, 100n + 1800n * 228350n, 1800), 228350);
});

test("harmonic mean liquidity follows the OracleLibrary formula; a zero delta gives none", () => {
  const max160 = (1n << 160n) - 1n;
  assert.equal(harmonicLiquidity(0n, 1n << 32n, 1800), (1800n * max160) / (1n << 64n));
  assert.equal(harmonicLiquidity(5n, 5n, 1800), null);
});

test("observe call data and answers round-trip", () => {
  assert.equal(observeData([1800, 0]), "0x883bdbfd" + w(32) + w(2) + w(1800) + w(0));
  const ans = "0x" + w(64) + w(64 + 32 * 3) + w(2) + w(-5) + w(7) + w(2) + w(11) + w(13);
  assert.deepEqual(decodeObserve(ans, 2), { ticks: [-5n, 7n], spl: [11n, 13n] });
  assert.equal(decodeObserve(ans, 3), null);
  assert.equal(decodeObserve("0x1234", 2), null);
  assert.equal(decodeObserve(null, 2), null);
});

test("oracle scale: 1e36 adjusted by decimals gives loan tokens per collateral token", () => {
  // NVDA (18 decimals) priced in USDG (6 decimals): Morpho price 1.2116e26 = 121.16 USDG per NVDA
  near(oracleToLoanPerCollateral(121160000000000000000000000n, 18, 6), 121.16);
  near(oracleToLoanPerCollateral(10n ** 36n, 18, 18), 1);
});

test("pool price: token order and decimals", () => {
  near(tickToRaw(0), 1);
  // raw token1/token0 = 1.2116e-10 with NVDA (18) as token0 and USDG (6) as token1 -> 121.16 USDG per NVDA
  near(rawToLoanPerCollateral(1.2116e-10, true, 18, 6), 121.16);
  // the same pool with USDG as token0: raw is NVDA per USDG
  near(rawToLoanPerCollateral(1 / 1.2116e-10, false, 18, 6), 121.16);
});

test("percent differences", () => {
  near(pctDiff(101, 100)!, 1);
  near(pctDiff(95, 100)!, -5);
  assert.equal(pctDiff(null, 1), null);
  assert.equal(pctDiff(1, 0), null);
});

test("cost to move in one liquidity range equals L times the change in sqrt price, plus the fee", () => {
  const L = 10n ** 18n;
  const sqrtP = 1n << 96n; // price 1
  const up = costToMove({ sqrtPriceX96: sqrtP, tick: 0, liquidity: L, ticks: [], pct: 10, feePips: 0 });
  near(up.amountIn, 1e18 * (Math.sqrt(1.1) - 1));
  assert.equal(up.token, 1);
  assert.equal(up.exhausted, false); // the current liquidity carries on to the target
  const down = costToMove({ sqrtPriceX96: sqrtP, tick: 0, liquidity: L, ticks: [], pct: -10, feePips: 0 });
  near(down.amountIn, 1e18 * (1 / Math.sqrt(0.9) - 1));
  assert.equal(down.token, 0);
  const fee = costToMove({ sqrtPriceX96: sqrtP, tick: 0, liquidity: L, ticks: [], pct: 10, feePips: 3000 });
  near(fee.amountIn, up.amountIn / 0.997);
});

test("cost to move crosses initialized ticks and picks up their liquidity", () => {
  const L = 10n ** 18n;
  // liquidity doubles above tick 400 (price 1.0408)
  const ticks = [
    { tick: -887270, liquidityNet: L },
    { tick: 400, liquidityNet: L },
    { tick: 887270, liquidityNet: -2n * L },
  ];
  const r = costToMove({ sqrtPriceX96: 1n << 96n, tick: 0, liquidity: L, ticks, pct: 10, feePips: 0 });
  const s400 = Math.pow(1.0001, 200);
  near(r.amountIn, 1e18 * (s400 - 1) + 2e18 * (Math.sqrt(1.1) - s400), 1e-9);
  assert.equal(r.exhausted, false);
  // a range with no liquidity costs nothing to cross
  const gap = costToMove({ sqrtPriceX96: 1n << 96n, tick: 0, liquidity: 0n, ticks: [{ tick: 400, liquidityNet: L }, { tick: 887270, liquidityNet: -L }], pct: 10, feePips: 0 });
  near(gap.amountIn, 1e18 * (Math.sqrt(1.1) - s400), 1e-9);
});

test("tick bitmap words cover the move and decode to ticks", () => {
  const words = bitmapWords(228350, 10, 12);
  assert.ok(words[0] <= Math.floor(Math.floor((228350 - 1134) / 10) / 256));
  assert.ok(words.at(-1)! >= Math.floor(Math.floor((228350 + 1134) / 10) / 256));
  assert.deepEqual(ticksInWord(2, 0b101n, 10), [5120, 5140]);
  assert.deepEqual(ticksInWord(-1, 1n << 255n, 60), [-60]);
});

test("feed rounds decode", () => {
  const r = decodeRound("0x" + w(7) + w(12_159_754_563n) + w(1) + w(1_797_350_847) + w(7));
  assert.deepEqual(r, { roundId: 7n, answer: 12_159_754_563n, updatedAt: 1_797_350_847 });
  assert.equal(decodeRound("0x00"), null);
});

const M: IndexedMarket = {
  id: "0x" + "ab".repeat(32),
  symbol: "NVDA",
  collateral: "0x" + "11".repeat(20),
  collateralDecimals: 18,
  loan: "0x" + "22".repeat(20),
  loanSymbol: "USDG",
  loanDecimals: 6,
  oracle: "0x" + "33".repeat(20),
  lltv: "770000000000000000",
  createdBlock: 1,
  kind: "twap",
  fromFactory: false,
  oracleFeed: null,
  twap: { pool: "0x" + "44".repeat(20), window: 1800 },
  oracleCodeSize: 3513,
  feedsInCode: [],
  pool: { address: "0x" + "44".repeat(20), fee: 500, oracles: true },
  feed: { address: "0x" + "55".repeat(20), name: "NVDA / USD", heartbeat: 86400, deviation: 0.5, hours: "24/5", description: null, decimals: 8 },
  feed247: null,
};

test("one market decodes from its seven answers", () => {
  const calls = marketCalls(M, "0x" + "66".repeat(20));
  assert.equal(calls.length, CALLS_PER_MARKET);
  const tick = 228350; // ~ 1.2116e-10 * 1e12 ... token0 = collateral
  const market = "0x" + w(100_000_000n) + w(1) + w(2_000_000n) + w(1) + w(1_797_000_000) + w(0);
  const price = "0x" + w(121_160_000_000_000_000_000_000_000n);
  const feed = "0x" + w(9) + w(12_000_000_000n) + w(1) + w(1_797_350_000) + w(9);
  const slot0 = "0x" + w(1n << 96n) + w(tick) + w(0).repeat(5);
  const liq = "0x" + w(10n ** 18n);
  const t0 = "0x" + w(BigInt(M.collateral));
  const obs = "0x" + w(64) + w(64 + 32 * 3) + w(2) + w(0) + w(BigInt(1800 * tick)) + w(2) + w(0) + w(1n << 40n);
  const x = decodeMarket(M, [market, price, feed, slot0, liq, t0, obs], 1, 1_797_350_100);
  near(x.oracle!, 121.16);
  near(x.feedUsd!, 120);
  assert.equal(x.feedAge, 100);
  near(x.poolTwap!, Math.pow(1.0001, tick) * 1e12);
  near(x.oracleVsFeed!, ((121.16 - 120) / 120) * 100);
  near(x.supplyUsd!, 100);
  assert.equal(x.supply, "100000000");
});

const base = { oracleRaw: "1", supply: "1", supplyUsd: 100, oracleVsFeed: 0, feedUpdatedAt: 1000 } as never as Parameters<typeof statusOf>[1];

test("status rules: green only when nothing trips; every rule leaves a reason", () => {
  const chainlink = { ...M, kind: "chainlink" as const };
  assert.equal(statusOf(chainlink, base, 1000).status, "green");
  assert.equal(statusOf(chainlink, { ...base, oracleVsFeed: 1.5 }, 1000).status, "amber");
  assert.equal(statusOf(chainlink, { ...base, oracleVsFeed: -6 }, 1000).status, "red");
  assert.equal(statusOf(chainlink, { ...base, oracleRaw: null }, 1000).status, "red");
  assert.equal(statusOf({ ...chainlink, kind: "unknown" }, base, 1000).status, "amber");
  assert.equal(statusOf({ ...chainlink, feed: null }, base, 1000).status, "amber");
  const stale = statusOf(chainlink, base, 1000 + 86400 + 3601);
  assert.equal(stale.status, "amber");
  assert.match(stale.reasons.join(" "), /heartbeat/);
  // TWAP: cheaper to move than the supplied assets -> red
  assert.equal(statusOf(M, base, 1000, 50).status, "red");
  assert.equal(statusOf(M, base, 1000, 5000).status, "green");
});
