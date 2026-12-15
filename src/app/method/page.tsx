import Link from "next/link";
import { explorerAddress } from "@/config/brand";
import { ETH_USD_FEED, MORPHO, ORACLE_FACTORY, STOCK_CODEHASH, STOCK_FACTORY, USDG_USD_FEED, V3_FACTORY } from "@/config/chainfacts";
import { PARAMS } from "@/config/contracts";
import { PageHead } from "@/components/site/PageHead";
import { SNAPSHOT } from "@/lib/markets";
import { LIMITS, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/method",
  title: "Method: how ORADEX reads and compares oracle prices | ORADEX",
  description: "Which markets are watched, how each oracle is classified, how prices are converted, the status rules, and how the cost to move a pool is estimated. With every limit.",
});

const A = ({ a, children }: { a: string; children: React.ReactNode }) => (
  <a className="ox-link break-all" href={explorerAddress(a)} target="_blank" rel="noreferrer">
    {children}
  </a>
);

function Block({ n, id, title, children }: { n: string; id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="ox-rule scroll-mt-20 py-12" data-reveal>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-2">
          <p className="ox-kicker">{n}</p>
          <h2 className="ox-h3">{title}</h2>
        </div>
        <div className="grid min-w-0 max-w-[860px] gap-4 break-words text-[16px] leading-7 text-muted">{children}</div>
      </div>
    </section>
  );
}

export default function MethodPage() {
  const s = SNAPSHOT.summary;
  return (
    <>
      <PageHead kicker="Method" title="How the board is read." muted="And where it stops.">
        <p>Every rule below is the code that runs. The board, the market pages and /api/board apply the same functions, and the tests in the repository check them.</p>
      </PageHead>
      <div className="ox-wrap pb-24">
        <Block n="01" id="scope" title="Which markets">
          <p>
            The list starts from every CreateMarket event of the Morpho Blue lending contracts on Robinhood Chain (<A a={MORPHO}>{MORPHO.slice(0, 10)}…</A>), read from block 0 in 10-million-block steps. A market is watched when its collateral is an official stock token and it had supply at the snapshot.
          </p>
          <p>
            A token counts as an official stock token only when both hold: its code hash is {STOCK_CODEHASH.slice(0, 10)}…, and the stock-token factory (<A a={STOCK_FACTORY}>{STOCK_FACTORY.slice(0, 10)}…</A>) returns that same address for the token&apos;s uid. A ticker is never enough: copies with the same symbol exist.
          </p>
          <p>
            Snapshot block {s.block.toLocaleString("en-US")}: {s.morphoMarkets} Morpho markets, {s.activeMarkets} with supply, {s.stockMarkets} of them on {s.stocks} stock tokens. The board reads every price live; only the list is a snapshot, and the board counts Morpho markets created after it.
          </p>
        </Block>
        <Block n="02" id="classes" title="Oracle classes">
          <p>
            <b className="text-ink">Chainlink feed.</b> The oracle exposes the feed it follows (BASE_FEED_1() or feed()) and that address is a published Chainlink feed on this chain. {s.kinds.chainlink ?? 0} markets.
          </p>
          <p>
            <b className="text-ink">Pool TWAP.</b> The oracle exposes a pool and a window and the pool is the Uniswap v3 factory&apos;s own pool for its tokens and fee (<A a={V3_FACTORY}>factory</A>). Its price is the pool&apos;s time-weighted average tick over the window. {s.kinds.twap ?? 0} market.
          </p>
          <p>
            <b className="text-ink">Unknown.</b> Everything else: custom contracts whose source public getters do not show, and factory oracles that name a feed outside the published list. When published feed addresses appear in an oracle&apos;s code, the market page lists them as a hint, not as proof. {s.kinds.unknown ?? 0} markets. Oracles made by the standard oracle factory are marked (<A a={ORACLE_FACTORY}>factory</A>).
          </p>
        </Block>
        <Block n="03" id="prices" title="Prices and gaps">
          <p>
            Oracle: price() is scaled by 1e36 and by the token decimals, so loan tokens per collateral token = price / 10^(36 + loan decimals − collateral decimals). Pool: the tick gives token1 per token0 as 1.0001^tick, turned around when the collateral is token1 and scaled by the decimals. The average over the window uses the two tick cumulatives from observe([window, 0]) and rounds toward negative infinity, as the pool library does.
          </p>
          <p>
            USD values use only Chainlink: the USDG/USD feed (<A a={USDG_USD_FEED}>{USDG_USD_FEED.slice(0, 10)}…</A>) and the ETH/USD feed (<A a={ETH_USD_FEED}>{ETH_USD_FEED.slice(0, 10)}…</A>). A gap is (a − b) / b in percent; the board shows oracle vs feed, pool vs feed and oracle vs pool.
          </p>
          <p>Every market is read in one block through Multicall3, so the three prices of a row belong to the same moment.</p>
        </Block>
        <Block n="04" id="feeds" title="Reference feeds">
          <p>
            The feed list is Chainlink&apos;s published directory for Robinhood Chain ({s.directoryFeeds} feeds). Every feed the board uses is read on chain: its description() and decimals() come from the contract itself, and the decimals are the ones used to read its answers. A stock is matched to its feed by the stock token&apos;s symbol and only among these feeds.
          </p>
          <p>Stock feeds come in two kinds: standard feeds that follow US trading hours (24/5) and pause while the market is closed, and 24/7 feeds. The board uses the standard feed as the reference and shows the 24/7 one on the market page where it exists. A feed is called late only when its answer is older than its heartbeat plus an hour.</p>
        </Block>
        <Block n="05" id="status" title="Status rules">
          <p>
            <b className="ox-bad">Flagged</b> when the oracle reverts or gives no answer, when oracle and feed differ by 5% or more, or, for a pool-average oracle, when moving the pool 10% is estimated to cost less than the assets supplied to the market.
          </p>
          <p>
            <b className="ox-warn">Check</b> when oracle and feed differ by 1% to 5%, when the feed is older than its heartbeat plus an hour, when the oracle could not be classified, or when the stock has no published feed.
          </p>
          <p>
            <b className="ox-good">In line</b> otherwise. In line means none of these rules tripped at that block; it is not a safety guarantee.
          </p>
        </Block>
        <Block n="06" id="cost" title="Cost to move">
          <p>
            For each pool the site reads slot0(), liquidity(), fee() and tickSpacing(), then the tick bitmap words that cover 12% either side and every initialized tick in them. It walks the price up and down 10% the way a swap does: within a range the input is L × Δ√P (token1) or L × Δ(1/√P) (token0); at each initialized tick the liquidity changes by its liquidityNet. The fee is added on the input. Inputs are valued with the stock feed (or the pool when there is none) and the loan token&apos;s USD feed.
          </p>
          <p>
            Worked example, pure arithmetic: a pool at price 1 with in-range liquidity L = 10^18 and no initialized tick within 10% needs L × (√1.1 − 1) ≈ 0.0488 × 10^18 units of token1 to lift its price 10%, plus the fee. Each initialized tick on the way adds or removes liquidity and changes the bill, which is why the site walks the real ticks of each pool.
          </p>
          <p>
            This is a rough floor of the capital involved at one block. Holding a moved price for the whole averaging window costs more, because arbitrage pulls it back; liquidity also changes. It is shown so the size of the market can be weighed against the depth of its pool, never as a recipe.
          </p>
        </Block>
        <Block n="07" id="history" title="History">
          <p>The 24-hour chart uses the pool&apos;s own observations: observe() at hourly points gives hourly averages (fewer hours if the pool keeps less history). Feed rounds are read back with getRoundData(). Oracle points are the readings recorded on chain plus the live value; before the recorder is deployed the chart has only the live oracle point.</p>
        </Block>
        <Block n="08" id="recorder" title="The recorder">
          <p>
            OradexRecorder stores one reading as an event: the oracle&apos;s price (taken from Morpho&apos;s own market parameters), the pool&apos;s {PARAMS.twapWindow / 60}-minute average tick and harmonic-mean liquidity, the feed&apos;s answer, time and decimals, flags for which reads answered, and the L2 block. It checks the pool against the factory and that the pool holds the collateral. The same market, pool and feed can be recorded once per {PARAMS.minGap / 60} minutes. See <Link className="ox-link" href="/evidence">evidence</Link>.
          </p>
        </Block>
        <Block n="09" id="limits" title="Limits">
          <p>{LIMITS}</p>
          <p>The classification reads public getters and bytecode; an oracle can follow a source it does not expose. The feed match is by symbol within the published list. The market list is a snapshot until the index script runs again.</p>
        </Block>
      </div>
    </>
  );
}
