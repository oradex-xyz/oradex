// Prints what the board and one market page read from the chain right now, without a server.
//   NODE_OPTIONS=--conditions=react-server npx tsx scripts/preview.ts [marketId]
import { getBoard } from "@/lib/server/board";
import { getMarket } from "@/lib/server/market";
import { FIRST_TWAP } from "@/lib/markets";

const b = await getBoard();
console.log(JSON.stringify({ block: b.block, counts: b.counts, oldest: b.oldestFeedAge, fresh: b.newMarketsSinceSnapshot, loanUsd: b.loanUsd }, null, 1));
for (const r of b.rows.slice(0, 6)) console.log(r.symbol, r.kind, r.live.status, r.live.oracleUsd?.toFixed(2), r.live.feedUsd?.toFixed(2), r.live.poolTwapUsd?.toFixed(2), r.live.oracleVsFeed?.toFixed(2), r.live.reasons.join(" | "));
const id = process.argv[2] ?? FIRST_TWAP?.id;
if (id) {
  const m = await getMarket(id);
  console.log(JSON.stringify({ live: m?.live, cost: m?.cost, pool: m?.history.pool.length, poolHours: m?.history.poolHours, feed: m?.history.feed.length, f247: m?.feed247Usd }, null, 1));
}
process.exit(0);
