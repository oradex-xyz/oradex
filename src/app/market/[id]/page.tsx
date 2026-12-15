import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { explorerAddress, explorerTx } from "@/config/brand";
import { recorderLive } from "@/config/contracts";
import { PriceChart } from "@/components/market/PriceChart";
import { RecordPanel } from "@/components/market/RecordPanel";
import { StatusChip } from "@/components/board/StatusChip";
import { PageHead } from "@/components/site/PageHead";
import { age, pct, short, usd, usdShort } from "@/lib/format";
import { KIND_WORD, MARKETS, marketById } from "@/lib/markets";
import { getMarket } from "@/lib/server/market";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = marketById(id);
  if (!m) return { title: "Market not found" };
  return pageMeta({
    path: `/market/${m.id}`,
    title: `${m.symbol} / ${m.loanSymbol} market: oracle, pool and feed | ORADEX`,
    description: `The ${m.symbol}/${m.loanSymbol} lending market on Robinhood Chain: its oracle price (${KIND_WORD[m.kind]}), the Uniswap v3 pool and the Chainlink feed, read live, with a 24-hour chart and the cost to move its pool.`,
  });
}

const A = ({ a }: { a: string | null | undefined }) =>
  a ? (
    <a className="ox-link ox-mono text-[13px]" href={explorerAddress(a)} target="_blank" rel="noreferrer">
      {short(a, 8, 6)}
    </a>
  ) : (
    <span className="text-faint">none</span>
  );

async function Live({ id }: { id: string }) {
  const v = await getMarket(id).catch(() => null);
  const m = marketById(id)!;
  if (!v) return <p className="ox-wrap ox-bad py-10">The chain could not be reached just now. Try again in a minute.</p>;
  const x = v.live;
  const pool = m.twap?.pool ?? m.pool?.address ?? null;
  return (
    <>
      <section className="ox-wrap grid gap-6 pb-14" data-testid="market-live">
        <div className="flex flex-wrap items-center gap-3">
          <StatusChip status={x.status} />
          <span className="text-[13px] text-muted">
            Read at block {v.block.toLocaleString("en-US")}, {new Date(v.readAt * 1000).toISOString().slice(11, 16)} UTC. A market in line is not a safety guarantee.
          </span>
        </div>
        {x.reasons.length ? (
          <ul className="grid gap-2" data-testid="market-reasons">
            {x.reasons.map((r) => (
              <li key={r} className="ox-note">
                {r}
              </li>
            ))}
          </ul>
        ) : null}
        <dl className="ox-kv four">
          <div>
            <dt className="ox-label">Oracle price</dt>
            <dd className="ox-num m-0 text-[36px]" data-testid="m-oracle">
              {usd(x.oracleUsd)}
            </dd>
            <span className="text-[13px] text-muted">
              {x.oracle !== null ? `${x.oracle.toFixed(4)} ${m.loanSymbol}` : "did not answer"} · {KIND_WORD[m.kind]}
            </span>
          </div>
          <div>
            <dt className="ox-label">Pool, {Math.round(x.twapWindow / 60)}-minute average</dt>
            <dd className="ox-num m-0 text-[36px]">{pool ? usd(x.poolTwapUsd) : "no pool"}</dd>
            <span className="text-[13px] text-muted">{pool ? `spot ${usd(x.poolSpotUsd)} · vs feed ${pct(x.poolVsFeed)}` : "no Uniswap v3 pool for this pair"}</span>
          </div>
          <div>
            <dt className="ox-label">Reference feed</dt>
            <dd className="ox-num m-0 text-[36px]">{m.feed ? usd(x.feedUsd) : "no feed"}</dd>
            <span className="text-[13px] text-muted">{m.feed ? `${m.feed.name} · updated ${age(x.feedAge)} ago` : "no published Chainlink feed for this stock"}</span>
          </div>
          <div>
            <dt className="ox-label">Oracle vs feed</dt>
            <dd className="ox-num m-0 text-[36px]">{pct(x.oracleVsFeed)}</dd>
            <span className="text-[13px] text-muted">oracle vs pool {pct(x.oracleVsPool, 3)}</span>
          </div>
        </dl>
      </section>

      <section className="ox-wrap grid gap-6 pb-14" aria-labelledby="chart-h">
        <h2 id="chart-h" className="ox-h3">
          Last 24 hours
        </h2>
        <div className="ox-panel p-4 md:p-6">
          <PriceChart pool={v.history.pool} feed={v.history.feed} oracle={v.history.oracle} now={v.readAt} />
        </div>
        {v.history.poolHours && v.history.poolHours < 24 ? <p className="text-[13px] text-muted">The pool keeps {v.history.poolHours} hours of observations, so its line starts there.</p> : null}
      </section>

      <section className="ox-wrap grid gap-6 pb-14" aria-labelledby="cost-h" id="cost">
        <h2 id="cost-h" className="ox-h3">
          Cost to move the pool 10%
        </h2>
        {v.cost ? (
          <>
            <dl className="ox-kv four" data-testid="cost">
              <div>
                <dt className="ox-label">Push the price up 10%</dt>
                <dd className="ox-num m-0 text-[32px]">{usdShort(v.cost.collateralUpUsd)}</dd>
                <span className="text-[13px] text-muted">{v.cost.upExhausted ? "the pool's liquidity ran out first" : "swap input, fee included"}</span>
              </div>
              <div>
                <dt className="ox-label">Push the price down 10%</dt>
                <dd className="ox-num m-0 text-[32px]">{usdShort(v.cost.collateralDownUsd)}</dd>
                <span className="text-[13px] text-muted">{v.cost.downExhausted ? "the pool's liquidity ran out first" : "swap input, fee included"}</span>
              </div>
              <div>
                <dt className="ox-label">Supplied to this market</dt>
                <dd className="ox-num m-0 text-[32px]">{usdShort(x.supplyUsd)}</dd>
                <span className="text-[13px] text-muted">borrowed {usdShort(x.borrowUsd)}</span>
              </div>
              <div>
                <dt className="ox-label">Pool</dt>
                <dd className="m-0">
                  <A a={v.cost.pool} />
                </dd>
                <span className="text-[13px] text-muted">
                  fee {(v.cost.feePips / 10_000).toFixed(2)}% · {v.cost.initializedTicks} initialized ticks walked
                </span>
              </div>
            </dl>
            <p className="ox-note max-w-[980px]">
              {m.kind === "twap"
                ? `This market's oracle reads the pool's ${Math.round(x.twapWindow / 60)}-minute average, so the pool price matters directly. `
                : "This market's oracle does not read this pool, so a pool move does not reach the oracle directly; the figure is shown for comparison. "}
              The estimate walks the pool&apos;s liquidity at one block. Holding a moved price for a whole averaging window costs more, because arbitrage pulls it back; it is a rough floor, never a recipe, and a high figure is not a safety guarantee.
            </p>
          </>
        ) : (
          <p className="text-muted">{pool ? "The pool could not be read just now." : "There is no Uniswap v3 pool for this pair, so there is nothing to move."}</p>
        )}
      </section>

      <section className="ox-wrap grid gap-6 pb-14" aria-labelledby="rec-h">
        <h2 id="rec-h" className="ox-h3">
          Record a reading
        </h2>
        {pool && m.feed ? <RecordPanel id={m.id} pool={pool} feed={m.feed.address} /> : <p className="text-muted">A reading needs a pool and a reference feed; this market lacks {pool ? "a feed" : "a pool"}. The recorder still accepts the oracle alone with zero addresses, from a script or the keeper.</p>}
        <div className="grid gap-3" data-testid="readings">
          <p className="ox-label">Readings on chain</p>
          {v.readings === null ? (
            <p className="text-[14px] text-muted">{recorderLive() ? "The readings could not be loaded just now." : "None: the recorder is not deployed yet."}</p>
          ) : v.readings.length === 0 ? (
            <p className="text-[14px] text-muted">No reading of this market yet.</p>
          ) : (
            <table className="ox-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th className="text-right">Oracle</th>
                  <th className="text-right">Pool avg</th>
                  <th className="text-right">Feed</th>
                  <th>Tx</th>
                </tr>
              </thead>
              <tbody>
                {[...v.readings]
                  .reverse()
                  .slice(0, 24)
                  .map((r) => (
                    <tr key={r.tx + r.block}>
                      <td className="ox-mono text-[13px]">{new Date(r.time * 1000).toISOString().slice(0, 16).replace("T", " ")}</td>
                      <td className="ox-mono text-right">{usd(r.oracleUsd)}</td>
                      <td className="ox-mono text-right">{usd(r.poolUsd)}</td>
                      <td className="ox-mono text-right">{usd(r.feedUsd)}</td>
                      <td>
                        <a className="ox-link ox-mono text-[12px]" href={explorerTx(r.tx)} target="_blank" rel="noreferrer">
                          {short(r.tx)}
                        </a>
                        {!r.matchesSite ? <span className="ml-2 text-[11px] text-faint">other pool/feed</span> : null}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}

export default async function MarketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = marketById(id);
  if (!m) notFound();
  const others = MARKETS.filter((o) => o.symbol === m.symbol && o.id !== m.id);
  return (
    <>
      <PageHead kicker={`Market · ${KIND_WORD[m.kind]}`} title={`${m.symbol} / ${m.loanSymbol}`} muted={`LLTV ${(Number(m.lltv) / 1e16).toFixed(1)}%`}>
        <p className="ox-mono break-all text-[13px]">{m.id}</p>
      </PageHead>
      <Suspense fallback={<p className="ox-wrap py-16 text-muted">Reading this market from the chain…</p>}>
        <Live id={m.id} />
      </Suspense>
      <section className="ox-wrap grid gap-6 pb-24" aria-labelledby="src-h">
        <h2 id="src-h" className="ox-h3">
          Sources
        </h2>
        <dl className="ox-kv">
          <div>
            <dt className="ox-label">Oracle</dt>
            <dd className="m-0">
              <A a={m.oracle} />
            </dd>
            <span className="text-[13px] text-muted">
              {KIND_WORD[m.kind]}
              {m.fromFactory ? ", made by the standard oracle factory" : ""}, {m.oracleCodeSize.toLocaleString("en-US")} bytes of code
            </span>
          </div>
          <div>
            <dt className="ox-label">Feed the oracle names</dt>
            <dd className="m-0">{m.oracleFeed ? <A a={m.oracleFeed.address} /> : <span className="text-faint">none it exposes</span>}</dd>
            <span className="text-[13px] text-muted">{m.oracleFeed ? (m.oracleFeed.name ?? "not in the published feed list") : m.feedsInCode.length ? `its code contains ${m.feedsInCode.length} published feed address(es)` : "no published feed address in its code"}</span>
          </div>
          <div>
            <dt className="ox-label">Reference feed</dt>
            <dd className="m-0">
              <A a={m.feed?.address} />
            </dd>
            <span className="text-[13px] text-muted">{m.feed ? `${m.feed.name}, heartbeat ${age(m.feed.heartbeat)}, ${m.feed.hours}` : "no published feed for this stock"}</span>
          </div>
          <div>
            <dt className="ox-label">Uniswap v3 pool</dt>
            <dd className="m-0">
              <A a={m.twap?.pool ?? m.pool?.address} />
            </dd>
            <span className="text-[13px] text-muted">{m.pool?.fee ? `fee tier ${(m.pool.fee / 10_000).toFixed(2)}%` : m.twap ? "the oracle's own pool" : "none for this pair"}</span>
          </div>
          <div>
            <dt className="ox-label">Collateral</dt>
            <dd className="m-0">
              <A a={m.collateral} />
            </dd>
            <span className="text-[13px] text-muted">{m.symbol}, official stock token, {m.collateralDecimals} decimals</span>
          </div>
          <div>
            <dt className="ox-label">Loan token</dt>
            <dd className="m-0">
              <A a={m.loan} />
            </dd>
            <span className="text-[13px] text-muted">
              {m.loanSymbol}, {m.loanDecimals} decimals · market created at block {m.createdBlock.toLocaleString("en-US")}
            </span>
          </div>
        </dl>
        {others.length ? (
          <p className="text-[14px] text-muted">
            Other {m.symbol} markets:{" "}
            {others.map((o, i) => (
              <span key={o.id}>
                {i ? ", " : ""}
                <Link className="ox-link" href={`/market/${o.id}`}>
                  {o.loanSymbol} {(Number(o.lltv) / 1e16).toFixed(1)}%
                </Link>
              </span>
            ))}
          </p>
        ) : null}
      </section>
    </>
  );
}
