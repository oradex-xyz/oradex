import Link from "next/link";
import { getBoard, type Board, type Row } from "@/lib/server/board";
import { getMarket, type MarketView } from "@/lib/server/market";
import { recorderLive } from "@/config/contracts";
import { FIRST_TWAP, KIND_WORD, SNAPSHOT } from "@/lib/markets";
import { age, pct, short, usd, usdShort } from "@/lib/format";
import { Marquee } from "@/components/home/Marquee";
import { Carousel, type Fact } from "@/components/home/Carousel";
import { Tabs, type TabItem } from "@/components/home/Tabs";
import { Spark } from "@/components/home/Spark";
import { StatusChip } from "@/components/board/StatusChip";

/* Server parts of the home page that need the chain. Each one is streamed behind its own Suspense boundary. */

const safeBoard = () => getBoard().catch(() => null);
const safeTwap = () => (FIRST_TWAP ? getMarket(FIRST_TWAP.id).catch(() => null) : Promise.resolve(null));

export async function HeroStats() {
  const b = await safeBoard();
  return <Stats board={b} />;
}

export function Stats({ board }: { board: Board | null | undefined }) {
  const loading = board === undefined;
  return (
    <dl className="grid grid-cols-1 gap-8 sm:grid-cols-3" data-testid="hero-stats">
      <div className="ox-stat grid gap-2">
        <dt>
          <Link href="/board" className="ox-link text-muted">
            Markets watched
          </Link>
        </dt>
        <dd>{SNAPSHOT.summary.stockMarkets}</dd>
      </div>
      <div className="ox-stat grid gap-2">
        <dt>Oldest feed age</dt>
        <dd data-testid="stat-oldest">{loading ? "…" : board?.oldestFeedAge ? age(board.oldestFeedAge.seconds) : "—"}</dd>
        {board?.oldestFeedAge ? <span className="text-[13px] text-faint">{board.oldestFeedAge.symbol} feed, 24/5 feeds pause off-hours</span> : null}
      </div>
      <div className="ox-stat grid gap-2">
        <dt>Readings recorded</dt>
        <dd data-testid="stat-readings">{loading ? "…" : (board?.readings ?? 0).toLocaleString("en-US")}</dd>
        {!recorderLive() ? <span className="text-[13px] text-faint">recorder not deployed yet</span> : null}
      </div>
    </dl>
  );
}

export async function LiveMarquee() {
  const b = await safeBoard();
  if (!b) return null;
  const seen = new Set<string>();
  const items = b.rows
    .filter((r) => r.live.feedUsd !== null && !seen.has(r.symbol) && seen.add(r.symbol))
    .map((r) => ({ symbol: r.symbol, price: usd(r.live.feedUsd), hours: r.feedHours }));
  return <Marquee items={items} />;
}

export async function LiveStrip() {
  const b = await safeBoard();
  const k = SNAPSHOT.summary.kinds;
  const cells = [
    { big: k.chainlink ?? 0, cap: "markets priced by a published Chainlink feed" },
    { big: k.unknown ?? 0, cap: "markets whose oracle source could not be classified" },
    { big: k.twap ?? 0, cap: "market priced by a pool average (TWAP)" },
  ];
  return (
    <div className="ox-strip" data-testid="strip">
      {cells.map((c, i) => (
        <div key={c.cap} className="ox-cell" data-reveal style={{ ["--d" as string]: i }}>
          <span className="big">{c.big}</span>
          <span className="cap">{c.cap}</span>
        </div>
      ))}
      <Link href="/board" className="ox-cell go" data-reveal style={{ ["--d" as string]: 3 }}>
        <span className="justify-self-end self-end text-right text-[64px] leading-none" aria-hidden="true">
          ↗
        </span>
        <span className="cap">
          Open the board
          {b ? (
            <span className="mt-1 block text-[14px] tracking-normal">
              {b.counts.green} in line · {b.counts.amber} to check · {b.counts.red} flagged, read at block {b.block.toLocaleString("en-US")}
            </span>
          ) : null}
        </span>
      </Link>
    </div>
  );
}

function PanelRow({ k, v, note }: { k: string; v: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-3">
      <span className="text-[14px] text-muted">{k}</span>
      <span className="text-right">
        <span className="ox-num text-[22px]">{v}</span>
        {note ? <span className="block text-[12px] text-faint">{note}</span> : null}
      </span>
    </div>
  );
}

export async function LiveTabs() {
  const m = await safeTwap();
  const sym = FIRST_TWAP ? `${FIRST_TWAP.symbol}/${FIRST_TWAP.loanSymbol}` : "";
  const head = (t: string) => (
    <p className="ox-label mb-4">
      {t} · {sym} · {m ? `block ${m.block.toLocaleString("en-US")}` : "chain not reached"}
    </p>
  );
  const href = FIRST_TWAP ? `/market/${FIRST_TWAP.id}` : "/board";
  const items: TabItem[] = [
    {
      title: "Oracle price",
      body: "What the lending market itself believes the collateral is worth: the oracle's price(), read from the lending contract's own market parameters and converted with the decimals of both tokens.",
      href,
      cta: "See the oracle of this market",
      panel: (
        <div>
          {head("Oracle")}
          <PanelRow k="price() in USD" v={usd(m?.live.oracleUsd)} />
          <PanelRow k="In loan tokens" v={m?.live.oracle !== null && m?.live.oracle !== undefined ? m.live.oracle.toFixed(4) : "—"} note={FIRST_TWAP?.loanSymbol} />
          <PanelRow k="Oracle contract" v={short(FIRST_TWAP?.oracle)} note={FIRST_TWAP ? KIND_WORD[FIRST_TWAP.kind] : undefined} />
        </div>
      ),
    },
    {
      title: "Pool average",
      body: "The Uniswap v3 pool of the same pair, from the factory, never from a list. Its spot price and the average over the oracle's window, from the pool's own observe().",
      href,
      cta: "See the pool's 24 hours",
      panel: (
        <div>
          {head("Pool")}
          <PanelRow k={`${Math.round((m?.live.twapWindow ?? 1800) / 60)}-minute average`} v={usd(m?.live.poolTwapUsd)} />
          <PanelRow k="Spot now" v={usd(m?.live.poolSpotUsd)} />
          <div className="mt-4 h-[140px]">
            <Spark points={m?.history.pool ?? []} />
          </div>
        </div>
      ),
    },
    {
      title: "Reference feed",
      body: "The stock's own Chainlink feed, checked on chain against the directory: its answer, its age, and its heartbeat. A 24/5 feed pauses while the US market is closed, so its age grows over nights and weekends.",
      href: "/method#feeds",
      cta: "How feeds are matched",
      panel: (
        <div>
          {head("Feed")}
          <PanelRow k="Answer" v={usd(m?.live.feedUsd)} note={FIRST_TWAP?.feed?.name ?? undefined} />
          <PanelRow k="Age" v={age(m?.live.feedAge)} note={FIRST_TWAP?.feed ? `heartbeat ${age(FIRST_TWAP.feed.heartbeat)} · ${FIRST_TWAP.feed.hours}` : undefined} />
          <PanelRow k="Oracle vs feed" v={pct(m?.live.oracleVsFeed)} />
        </div>
      ),
    },
    {
      title: "Cost to move",
      body: "For an oracle that trusts a pool average: the swap size that would move the pool 10%, walked tick by tick through the pool's real liquidity. A rough floor that ignores arbitrage, never a recipe.",
      href: "/method#cost",
      cta: "How the estimate is made",
      panel: (
        <div>
          {head("Cost to move 10%")}
          <PanelRow k="Push the price up" v={usdShort(m?.cost?.collateralUpUsd)} />
          <PanelRow k="Push the price down" v={usdShort(m?.cost?.collateralDownUsd)} />
          <PanelRow k="Supplied to the market" v={usdShort(m?.live.supplyUsd)} note="what a moved price could reach" />
        </div>
      ),
    },
  ];
  return <Tabs items={items} />;
}

export async function LiveFacts() {
  const b = await safeBoard();
  if (!b) return <p className="ox-body">The chain could not be reached just now; the facts appear on the next load.</p>;
  const facts: Fact[] = [];
  const at = `Read at block ${b.block.toLocaleString("en-US")}`;
  const withGap = b.rows.filter((r) => r.live.oracleVsFeed !== null);
  const widest = [...withGap].sort((x, y) => Math.abs(y.live.oracleVsFeed!) - Math.abs(x.live.oracleVsFeed!))[0];
  facts.push({
    quote: `${withGap.length} of ${b.rows.length} stock-token markets have both an oracle answer and a reference feed to compare it with. ${b.rows.length - withGap.length} cannot be compared: the stock has no published feed, or the oracle did not answer.`,
    source: "Oracle vs feed coverage",
    detail: at,
  });
  if (widest)
    facts.push({
      quote: `The widest oracle-to-feed gap on the board is ${pct(widest.live.oracleVsFeed)}, in the ${widest.symbol}/${widest.loanSymbol} market. A gap is not proof of a fault: feeds and oracles update on their own schedules.`,
      source: `${widest.symbol} / ${widest.loanSymbol}`,
      detail: `${at} · oracle ${short(widest.oracle)}`,
    });
  if (b.oldestFeedAge)
    facts.push({
      quote: `The oldest reference answer on the board is ${age(b.oldestFeedAge.seconds)} old, from the ${b.oldestFeedAge.symbol} feed. Stock feeds that follow US trading hours stop updating when the market closes.`,
      source: "Feed age",
      detail: `${at} · feed ${short(b.oldestFeedAge.feed)}`,
    });
  facts.push({
    quote: `${b.counts.unknown} markets use an oracle whose price source could not be read from public getters. Unknown is not bad; it means the board cannot say what the oracle follows.`,
    source: "Unclassified oracles",
    detail: `Snapshot block ${SNAPSHOT.summary.block.toLocaleString("en-US")} · ${at}`,
  });
  return <Carousel facts={facts} />;
}

function cardOf(r: Row) {
  return (
    <Link key={r.id} href={`/market/${r.id}`} className="ox-card" data-reveal>
      <div className="ox-frame grid h-[180px] content-between p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="ox-label">{KIND_WORD[r.kind]}</span>
          <StatusChip status={r.live.status} />
        </div>
        <div className="flex items-end justify-between gap-3">
          <span className="ox-num text-[40px] leading-none">{pct(r.live.oracleVsFeed)}</span>
          <span className="text-right text-[12px] text-faint">oracle vs feed</span>
        </div>
      </div>
      <p className="ox-label">{r.live.feedAge !== null ? `feed ${age(r.live.feedAge)} old` : "no reference feed"}</p>
      <h3 className="t text-[24px] leading-9 font-semibold tracking-[-0.03em] transition-colors">
        {r.symbol} / {r.loanSymbol}
      </h3>
      <p className="ox-body line-clamp-3">{r.live.reasons[0] ?? "Nothing on this market trips a rule right now."}</p>
    </Link>
  );
}

export async function LiveWatch() {
  const [b, m] = await Promise.all([safeBoard(), safeTwap()]);
  if (!b) return <p className="ox-body">The chain could not be reached just now.</p>;
  const order = { red: 0, amber: 1, grey: 2, green: 3 } as const;
  const pick = b.rows
    .filter((r) => r.kind !== "twap")
    .sort((x, y) => order[x.live.status] - order[y.live.status] || Math.abs(y.live.oracleVsFeed ?? 0) - Math.abs(x.live.oracleVsFeed ?? 0))
    .slice(0, 3);
  return (
    <div className="grid gap-14">
      {FIRST_TWAP ? <Featured m={m} /> : null}
      <div className="ox-rule grid gap-10 pt-14 md:grid-cols-3">{pick.map(cardOf)}</div>
    </div>
  );
}

function Featured({ m }: { m: MarketView | null }) {
  const t = FIRST_TWAP!;
  return (
    <Link href={`/market/${t.id}`} className="ox-card grid gap-10 lg:grid-cols-[572px_1fr]" data-reveal data-testid="featured">
      <div className="grid content-start gap-4">
        <p className="font-[family-name:var(--font-display)] text-[16px] font-medium text-muted">{m ? `Read at block ${m.block.toLocaleString("en-US")}` : "Live"}</p>
        <h3 className="t ox-h3 transition-colors">
          {t.symbol} / {t.loanSymbol}: the one stock-token market priced by a pool average
        </h3>
        <p className="ox-body">
          Its oracle reads the {Math.round((t.twap?.window ?? 1800) / 60)}-minute average of the Uniswap v3 pool. Right now that average is {usd(m?.live.poolTwapUsd)}, the oracle says {usd(m?.live.oracleUsd)} and the Chainlink feed says {usd(m?.live.feedUsd)}. Moving the pool 10% up is estimated at{" "}
          {usdShort(m?.cost?.collateralUpUsd)}; the market holds {usdShort(m?.live.supplyUsd)} of supplied assets.
        </p>
        <span className="flex items-center justify-between text-[18px]">
          Open the market <span className="text-[44px] leading-none">↗</span>
        </span>
      </div>
      <div className="ox-frame h-[357px] p-4">
        <Spark points={m?.history.pool ?? []} />
      </div>
    </Link>
  );
}
