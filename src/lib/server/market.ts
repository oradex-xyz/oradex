import "server-only";
import { decodeEventLog } from "viem";
import { LOAN_USD_FEED, MORPHO } from "@/config/chainfacts";
import { CONTRACTS, recorderLive } from "@/config/contracts";
import { RECORDER_ABI } from "@/lib/abi";
import { rpc } from "@/lib/feeds/rpc";
import { marketById } from "@/lib/markets";
import {
  SEL,
  decodeMarket,
  decodeObserve,
  decodeRound,
  getRoundDataCall,
  marketCalls,
  meanTick,
  observeData,
  oracleToLoanPerCollateral,
  rawToLoanPerCollateral,
  statusOf,
  tickToRaw,
  wordAt,
  type IndexedMarket,
  type LiveMarket,
} from "@/lib/oracle";
import { cacheGet, cacheSet } from "@/lib/server/cache";
import { blockNumber, multicall } from "@/lib/server/chain";
import { costFor, type Cost } from "@/lib/server/cost";
import { unixNow } from "@/lib/time";

export type Point = { t: number; usd: number };
export type Reading = { block: number; time: number; tx: string; oracleUsd: number | null; poolUsd: number | null; feedUsd: number | null; feedUpdatedAt: number | null; flags: number; pool: string; feed: string; matchesSite: boolean };

export type MarketView = {
  market: IndexedMarket;
  readAt: number;
  block: number;
  live: LiveMarket;
  cost: Cost | null;
  feed247Usd: number | null;
  history: { pool: Point[]; poolHours: number; feed: Point[]; oracle: Point[] };
  readings: Reading[] | null;
};

const TTL = 45;
const flights = new Map<string, Promise<MarketView | null>>();

export async function getMarket(id: string): Promise<MarketView | null> {
  const m = marketById(id);
  if (!m) return null;
  const key = `market:v1:${m.id}`;
  const hit = await cacheGet(key);
  if (hit) return JSON.parse(hit) as MarketView;
  let f = flights.get(key);
  if (!f) {
    f = build(m)
      .then(async (v) => {
        if (v) await cacheSet(key, JSON.stringify(v), TTL);
        return v;
      })
      .finally(() => flights.delete(key));
    flights.set(key, f);
  }
  return f;
}

async function build(m: IndexedMarket): Promise<MarketView> {
  const now = unixNow();
  const loanFeed = LOAN_USD_FEED[m.loan.toLowerCase()];
  const [head, a] = await Promise.all([
    blockNumber(),
    multicall([...marketCalls(m, MORPHO), { to: loanFeed, data: SEL.latestRoundData }, m.feed247 ? { to: m.feed247.address, data: SEL.latestRoundData } : { to: loanFeed, data: SEL.latestRoundData }]),
  ]);
  const loan = decodeRound(a[7]);
  const loanUsd = loan ? Number(loan.answer) / 1e8 : null;
  const x = decodeMarket(m, a.slice(0, 7), loanUsd, now);
  const cost = m.pool || m.twap ? await costFor(m, x).catch(() => null) : null;
  const s = statusOf(m, x, now, m.kind === "twap" ? (cost?.collateralUpUsd ?? null) : undefined);
  const f247 = m.feed247 ? decodeRound(a[8]) : null;
  const [pool, feed, readings] = await Promise.all([poolHistory(m, loanUsd, now).catch(() => ({ points: [], hours: 0 })), feedHistory(m, now).catch(() => []), readingsOf(m, loanUsd).catch(() => null)]);
  const oracle: Point[] = (readings ?? []).filter((r) => r.oracleUsd !== null).map((r) => ({ t: r.time, usd: r.oracleUsd! }));
  if (x.oracleUsd !== null) oracle.push({ t: now, usd: x.oracleUsd });
  return {
    market: m,
    readAt: now,
    block: head,
    live: { ...x, ...s },
    cost,
    feed247Usd: f247 && m.feed247 ? Number(f247.answer) / 10 ** m.feed247.decimals : null,
    history: { pool: pool.points, poolHours: pool.hours, feed, oracle },
    readings,
  };
}

/** Hourly time-weighted pool prices over the last 24 hours (fewer when the pool keeps a shorter observation history). */
async function poolHistory(m: IndexedMarket, loanUsd: number | null, now: number): Promise<{ points: Point[]; hours: number }> {
  const pool = m.twap?.pool ?? m.pool?.address;
  if (!pool || loanUsd === null) return { points: [], hours: 0 };
  const t0 = wordAt((await multicall([{ to: pool, data: SEL.token0 }]))[0], 0);
  const collIs0 = t0 !== null && `0x${t0.toString(16).padStart(40, "0")}` === m.collateral.toLowerCase();
  for (const hours of [24, 12, 6, 2]) {
    const ago = Array.from({ length: hours + 1 }, (_, i) => (hours - i) * 3600);
    const r = (await multicall([{ to: pool, data: observeData(ago) }]))[0];
    const o = decodeObserve(r, ago.length);
    if (!o) continue;
    const points: Point[] = [];
    for (let i = 1; i < ago.length; i++) {
      const tick = meanTick(o.ticks[i - 1], o.ticks[i], 3600);
      points.push({ t: now - ago[i], usd: rawToLoanPerCollateral(tickToRaw(tick), collIs0, m.collateralDecimals, m.loanDecimals) * loanUsd });
    }
    return { points, hours };
  }
  return { points: [], hours: 0 };
}

/** Rounds of the stock's reference feed back to 24 hours ago (at least the two latest). */
async function feedHistory(m: IndexedMarket, now: number): Promise<Point[]> {
  if (!m.feed) return [];
  const latest = decodeRound((await multicall([{ to: m.feed.address, data: SEL.latestRoundData }]))[0]);
  if (!latest) return [];
  const dec = 10 ** m.feed.decimals;
  const out: Point[] = [{ t: latest.updatedAt, usd: Number(latest.answer) / dec }];
  const phase = latest.roundId >> 64n;
  let agg = latest.roundId & ((1n << 64n) - 1n);
  for (let page = 0; page < 3 && agg > 1n; page++) {
    const ids: bigint[] = [];
    for (let k = 0; k < 20 && agg > 1n; k++) ids.push((phase << 64n) | --agg);
    const rs = await multicall(ids.map((id) => getRoundDataCall(m.feed!.address, id)));
    let older = false;
    for (const r of rs) {
      const d = decodeRound(r);
      if (!d || d.updatedAt === 0) continue;
      out.push({ t: d.updatedAt, usd: Number(d.answer) / dec });
      if (d.updatedAt < now - 86_400) older = true;
    }
    if (older && out.length >= 2) break;
  }
  return out.sort((p, q) => p.t - q.t);
}

const READING_TOPIC = "0x5cb60e4a2abf579ad9a755f4cca427b00ab954f5bab25cd3833f7afb57cbb447";

/** Recorder readings of this market (null before the recorder is deployed). */
export async function readingsOf(m: IndexedMarket, loanUsd: number | null): Promise<Reading[] | null> {
  if (!recorderLive()) return null;
  const head = await blockNumber();
  const out: Reading[] = [];
  for (let from = Math.max(0, CONTRACTS.deployBlock); from <= head; from += 9_000_000) {
    const to = Math.min(head, from + 8_999_999);
    const logs = await rpc<{ topics: string[]; data: string; blockNumber: string; transactionHash: string }[]>("eth_getLogs", [
      { address: CONTRACTS.recorder, topics: [READING_TOPIC, m.id], fromBlock: `0x${from.toString(16)}`, toBlock: `0x${to.toString(16)}` },
    ]);
    for (const l of logs) {
      try {
        const ev = decodeEventLog({ abi: RECORDER_ABI, data: l.data as `0x${string}`, topics: l.topics as [`0x${string}`, ...`0x${string}`[]] });
        const a = ev.args as unknown as { oraclePrice: bigint; pool: string; twapTick: number; feed: string; feedAnswer: bigint; feedUpdatedAt: bigint; feedDecimals: number; flags: number; l2Block: bigint; time: bigint };
        const oracle = a.flags & 1 ? oracleToLoanPerCollateral(a.oraclePrice, m.collateralDecimals, m.loanDecimals) : null;
        let pool: number | null = null;
        if (a.flags & 2) {
          // token order: the collateral is token0 when its address sorts first
          const collIs0 = m.collateral.toLowerCase() < m.loan.toLowerCase();
          pool = rawToLoanPerCollateral(tickToRaw(Number(a.twapTick)), collIs0, m.collateralDecimals, m.loanDecimals);
        }
        out.push({
          block: Number(a.l2Block),
          time: Number(a.time),
          tx: l.transactionHash,
          oracleUsd: oracle !== null && loanUsd !== null ? oracle * loanUsd : null,
          poolUsd: pool !== null && loanUsd !== null ? pool * loanUsd : null,
          feedUsd: a.flags & 4 ? Number(a.feedAnswer) / 10 ** a.feedDecimals : null,
          feedUpdatedAt: a.flags & 4 ? Number(a.feedUpdatedAt) : null,
          flags: a.flags,
          pool: a.pool.toLowerCase(),
          feed: a.feed.toLowerCase(),
          matchesSite: a.pool.toLowerCase() === (m.twap?.pool ?? m.pool?.address ?? "").toLowerCase() && a.feed.toLowerCase() === (m.feed?.address ?? "").toLowerCase(),
        });
      } catch {
        // not a Reading event
      }
    }
  }
  return out.slice(-500);
}
