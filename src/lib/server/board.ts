import "server-only";
import { CREATE_MARKET_TOPIC, ETH_USD_FEED, MORPHO, USDG, USDG_USD_FEED, WETH } from "@/config/chainfacts";
import { CONTRACTS, recorderLive } from "@/config/contracts";
import { rpc } from "@/lib/feeds/rpc";
import { MARKETS, SNAPSHOT } from "@/lib/markets";
import { CALLS_PER_MARKET, SEL, decodeMarket, decodeRound, marketCalls, statusOf, wordAt, type IndexedMarket, type LiveMarket } from "@/lib/oracle";
import { cacheGet, cacheSet } from "@/lib/server/cache";
import { blockNumber, multicall } from "@/lib/server/chain";
import { costFor, type Cost } from "@/lib/server/cost";
import { unixNow } from "@/lib/time";

export type Row = Pick<IndexedMarket, "id" | "symbol" | "kind" | "loanSymbol" | "oracle" | "lltv" | "fromFactory"> & {
  feedName: string | null;
  feedHours: string | null;
  feedHeartbeat: number | null;
  pool: string | null;
  poolFee: number | null;
  live: LiveMarket;
  cost: Cost | null;
};

export type Board = {
  readAt: number;
  block: number;
  loanUsd: { USDG: number | null; WETH: number | null; usdgUpdatedAt: number | null; ethUpdatedAt: number | null };
  rows: Row[];
  counts: { markets: number; green: number; amber: number; red: number; grey: number; twap: number; chainlink: number; unknown: number };
  oldestFeedAge: { seconds: number; symbol: string; feed: string } | null;
  newMarketsSinceSnapshot: number | null;
  readings: number | null;
  snapshotBlock: number;
};

const TTL = 60;
let flight: Promise<Board> | null = null;

/** Reads every market of the snapshot live (about seven multicalls), with a 60-second shared cache and one read in flight. */
export async function getBoard(): Promise<Board> {
  const hit = await cacheGet("board:v1");
  if (hit) return JSON.parse(hit) as Board;
  flight ??= build()
    .then(async (b) => {
      await cacheSet("board:v1", JSON.stringify(b), TTL);
      return b;
    })
    .finally(() => {
      flight = null;
    });
  return flight;
}

async function build(): Promise<Board> {
  const now = unixNow();
  const [head, loanAnswers] = await Promise.all([blockNumber(), multicall([{ to: USDG_USD_FEED, data: SEL.latestRoundData }, { to: ETH_USD_FEED, data: SEL.latestRoundData }])]);
  const usdg = decodeRound(loanAnswers[0]);
  const eth = decodeRound(loanAnswers[1]);
  const loanUsd: Record<string, number | null> = { [USDG]: usdg ? Number(usdg.answer) / 1e8 : null, [WETH]: eth ? Number(eth.answer) / 1e8 : null };
  const answers = await multicall(MARKETS.flatMap((m) => marketCalls(m, MORPHO)));
  const rows: Row[] = [];
  for (let i = 0; i < MARKETS.length; i++) {
    const m = MARKETS[i];
    const x = decodeMarket(m, answers.slice(i * CALLS_PER_MARKET, (i + 1) * CALLS_PER_MARKET), loanUsd[m.loan.toLowerCase()] ?? null, now);
    const cost = m.kind === "twap" ? await costFor(m, x).catch(() => null) : null;
    const s = statusOf(m, x, now, cost?.collateralUpUsd ?? null);
    rows.push({
      id: m.id,
      symbol: m.symbol,
      kind: m.kind,
      loanSymbol: m.loanSymbol,
      oracle: m.oracle,
      lltv: m.lltv,
      fromFactory: m.fromFactory,
      feedName: m.feed?.name ?? null,
      feedHours: m.feed?.hours ?? null,
      feedHeartbeat: m.feed?.heartbeat ?? null,
      pool: m.pool?.address ?? null,
      poolFee: m.pool?.fee ?? null,
      live: { ...x, ...s },
      cost,
    });
  }
  const counts = { markets: rows.length, green: 0, amber: 0, red: 0, grey: 0, twap: 0, chainlink: 0, unknown: 0 };
  for (const r of rows) {
    counts[r.live.status]++;
    counts[r.kind]++;
  }
  let oldest: Board["oldestFeedAge"] = null;
  for (const r of rows) {
    const m = MARKETS.find((k) => k.id === r.id)!;
    if (r.live.feedAge !== null && m.feed && (!oldest || r.live.feedAge > oldest.seconds)) oldest = { seconds: r.live.feedAge, symbol: r.symbol, feed: m.feed.address };
  }
  const [fresh, readings] = await Promise.all([newMarkets(head).catch(() => null), totalReadings().catch(() => null)]);
  return {
    readAt: now,
    block: head,
    loanUsd: { USDG: loanUsd[USDG], WETH: loanUsd[WETH], usdgUpdatedAt: usdg?.updatedAt ?? null, ethUpdatedAt: eth?.updatedAt ?? null },
    rows,
    counts,
    oldestFeedAge: oldest,
    newMarketsSinceSnapshot: fresh,
    readings,
    snapshotBlock: SNAPSHOT.summary.block,
  };
}

/** Morpho markets created after the snapshot block (any collateral). Needs the official RPC (public mirrors refuse logs). */
async function newMarkets(head: number): Promise<number> {
  const from = SNAPSHOT.summary.block + 1;
  if (head - from > 9_900_000) return Promise.reject(new Error("range"));
  const logs = await rpc<unknown[]>("eth_getLogs", [{ address: MORPHO, topics: [CREATE_MARKET_TOPIC], fromBlock: `0x${from.toString(16)}`, toBlock: `0x${head.toString(16)}` }]);
  return Array.isArray(logs) ? logs.length : 0;
}

/** totalReadings() of the recorder, or null before it is deployed. */
export async function totalReadings(): Promise<number | null> {
  if (!recorderLive()) return null;
  const r = await multicall([{ to: CONTRACTS.recorder, data: "0x9e6fb472" }]);
  const v = wordAt(r[0], 0);
  return v === null ? null : Number(v);
}
