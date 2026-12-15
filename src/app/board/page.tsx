import { Suspense } from "react";
import { BoardTable } from "@/components/board/BoardTable";
import { PageHead } from "@/components/site/PageHead";
import { getBoard } from "@/lib/server/board";
import { SNAPSHOT } from "@/lib/markets";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = pageMeta({
  path: "/board",
  title: "Board: oracle, pool and feed of every stock-token market | ORADEX",
  description: `Every lending market on Robinhood Chain with an official stock token as collateral (${SNAPSHOT.summary.stockMarkets} markets): the oracle's price, the Uniswap v3 pool and the Chainlink feed, read live, with gaps and feed ages.`,
});

async function Live({ kind }: { kind: string | null }) {
  const b = await getBoard().catch(() => null);
  if (!b) return <p className="ox-wrap ox-bad py-10">The chain could not be reached just now. The board reads every market live; try again in a minute.</p>;
  return <BoardTable board={b} initialKind={kind} />;
}

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  return (
    <>
      <PageHead kicker="Board" title="Every stock-token market." muted="Three prices each.">
        <p>
          {SNAPSHOT.summary.stockMarkets} lending markets whose collateral is an official stock token, each with the price its oracle reports, the Uniswap v3 pool of the same pair and the stock&apos;s Chainlink feed, read in one block and refreshed every minute. Colours follow the rules on the method page; a market in line is not a safety guarantee.
        </p>
      </PageHead>
      <Suspense fallback={<p className="ox-wrap py-16 text-muted" data-testid="board-loading">Reading {SNAPSHOT.summary.stockMarkets} markets from the chain…</p>}>
        <Live kind={kind ?? null} />
      </Suspense>
    </>
  );
}
