import Link from "next/link";
import { Suspense } from "react";
import { BRAND } from "@/config/brand";
import { MORPHO, ORACLE_FACTORY, STOCK_FACTORY, V3_FACTORY, MULTICALL3, ARBSYS } from "@/config/chainfacts";
import { POWERS, recorderLive, CONTRACTS } from "@/config/contracts";
import { explorerAddress } from "@/config/brand";
import { HeroCanvas } from "@/components/home/HeroCanvas";
import { Diagram } from "@/components/home/Diagram";
import { Faq, type QA } from "@/components/home/Faq";
import { HeroStats, LiveFacts, LiveMarquee, LiveStrip, LiveTabs, LiveWatch, Stats } from "@/components/home/Live";
import { ReadNow } from "@/components/read/ReadNow";
import { JsonLd } from "@/components/site/JsonLd";
import { FIRST_TWAP, SNAPSHOT } from "@/lib/markets";
import { short } from "@/lib/format";
import { HOME_DESCRIPTION, HOME_TITLE, faqLd, pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = pageMeta({ path: "/", title: HOME_TITLE, description: HOME_DESCRIPTION });

const FAQ: QA[] = [
  {
    q: "What does ORADEX compare?",
    a: "For every lending market on Robinhood Chain whose collateral is an official stock token: the price the market's oracle reports, the price in the Uniswap v3 pool of the same pair (spot and a 30-minute average), and the stock's published Chainlink feed. It shows the gaps between them and how old the feed's answer is.",
  },
  {
    q: "Is a big gap proof that something is wrong?",
    a: "No. Feeds update on a heartbeat or a price move, pools move with every trade, and 24/5 stock feeds pause while the US market is closed. A gap is a reason to look closer. A market marked in line is not a safety guarantee either.",
  },
  {
    q: "What is the cost to move?",
    a: "For an oracle that trusts a pool average, the swap size that would move the pool's price 10%, walked tick by tick through the liquidity the pool holds at that block, fee included. Holding a moved price for the whole window costs more because arbitrage pulls it back, so treat it as a rough floor, not a plan.",
  },
  {
    q: "Who can record a reading?",
    a: "Anyone, from their own wallet, paying only gas. The OradexRecorder contract reads the oracle from the lending contract itself, accepts only the factory's own pool for the pair and checks the feed has code, then stores all three answers in one event. The same market, pool and feed can be recorded once per 50 minutes.",
  },
  {
    q: `What does the ${BRAND.symbol} token do?`,
    a: `Nothing on this site needs it: the board, the market pages and recording a reading are free apart from gas. Deviation alerts and other token features are a concept on the roadmap, not built.`,
  },
];

export default function Home() {
  const tiles: { name: string; addr: string; what: string }[] = [
    { name: "Lending contract", addr: MORPHO, what: "Markets, their oracles and supply" },
    { name: "Uniswap v3 factory", addr: V3_FACTORY, what: "The canonical pool of each pair" },
    { name: "Stock-token factory", addr: STOCK_FACTORY, what: "Which tokens are official stocks" },
    { name: "Oracle factory", addr: ORACLE_FACTORY, what: "Where standard oracles were made" },
    { name: `${SNAPSHOT.summary.directoryFeeds} Chainlink feeds`, addr: "", what: "Stock and loan-token reference prices" },
    { name: "ArbSys", addr: ARBSYS, what: "The L2 block number of a reading" },
    { name: "Multicall3", addr: MULTICALL3, what: "One block for every board read" },
    { name: "OradexRecorder", addr: recorderLive() ? CONTRACTS.recorder : "", what: recorderLive() ? "Readings anyone can record" : "Written and tested, not deployed yet" },
  ];
  return (
    <>
      <JsonLd data={faqLd(FAQ)} />
      <section className="ox-hero" aria-labelledby="hero-title">
        <HeroCanvas />
        <div className="ox-wrap relative pt-6 md:pt-[200px]">
          <h1 id="hero-title" className="ox-h1">
            <span className="ox-in-x block">Oracle, pool, feed.</span>
            <span className="ox-in-x block text-muted" style={{ ["--d" as string]: 1 }}>
              Side by side.
            </span>
          </h1>
        </div>
        <div className="relative mt-20 border-t border-line md:mt-[118px]">
          <span className="ox-cross left-1/2 top-0 hidden md:block" aria-hidden="true" />
          <div className="ox-wrap grid gap-10 py-12 md:grid-cols-2 md:gap-0 md:py-8">
            <p className="ox-lead ox-rise max-w-[600px] md:pr-10" style={{ ["--d" as string]: 2 }}>
              {BRAND.name} reads every lending market on Robinhood Chain that takes a stock token as collateral, and puts the price its oracle reports next to the pool of the same pair and the stock&apos;s Chainlink feed. Where an oracle trusts a pool average, it estimates what moving that pool would cost.
            </p>
            <div className="ox-rise md:border-l md:border-line md:pl-10" style={{ ["--d" as string]: 3 }}>
              <Suspense fallback={<Stats board={undefined} />}>
                <HeroStats />
              </Suspense>
            </div>
          </div>
        </div>
        {FIRST_TWAP ? <ReadNow market={FIRST_TWAP} /> : null}
      </section>

      <Suspense fallback={<div className="h-[136px] bg-band" />}>
        <LiveMarquee />
      </Suspense>

      <section className="ox-wrap ox-sec ox-sechead">
        <p className="ox-kicker" data-reveal>
          01
        </p>
        <h2 className="ox-h2" data-reveal>
          Three prices for every loan
        </h2>
        <p className="ox-lead max-w-[1280px]" data-reveal>
          A lending market trusts one oracle to say what its collateral is worth. On Robinhood Chain most stock-token markets read a Chainlink feed, some read custom contracts whose source cannot be seen from their public getters, and one reads the average price of a Uniswap pool. {BRAND.name} reads the oracle, the pool and the feed in the same block, so a gap or a paused feed is visible to anyone who looks.
        </p>
      </section>
      <Diagram />

      <section className="ox-wrap ox-sec ox-sechead">
        <p className="ox-kicker" data-reveal>
          02
        </p>
        <h2 className="ox-h2" data-reveal>
          Where the prices come from
        </h2>
        <p className="ox-lead max-w-[1280px]" data-reveal>
          Each market&apos;s oracle is classified from the chain: it names a published Chainlink feed, it reads a Uniswap v3 pool through observe(), or it does neither in a way public getters can show. {SNAPSHOT.summary.stockMarkets} markets across {SNAPSHOT.summary.stocks} stock tokens, from the lending contract&apos;s own CreateMarket events.
        </p>
      </section>
      <Suspense fallback={<div className="ox-strip h-[252px]" />}>
        <LiveStrip />
      </Suspense>

      <section className="pt-[clamp(72px,8.3vw,120px)]" aria-labelledby="s03">
        <div className="ox-wrap ox-sechead pb-4">
          <p className="ox-kicker" data-reveal>
            03
          </p>
          <h2 id="s03" className="ox-h2" data-reveal>
            What {BRAND.name} reads
          </h2>
        </div>
        <Suspense fallback={<div className="ox-wrap h-[560px]" />}>
          <LiveTabs />
        </Suspense>
      </section>

      <section className="ox-wrap ox-sec ox-sechead" aria-labelledby="s04">
        <p className="ox-kicker" data-reveal>
          04
        </p>
        <h2 id="s04" className="ox-h2" data-reveal>
          Contracts it reads
        </h2>
        <p className="ox-lead max-w-[1280px]" data-reveal>
          Every number on this site comes from these contracts on Robinhood Chain. Nothing is typed in by hand; each address opens on the explorer.
        </p>
        <div className="ox-tiles mt-6">
          {tiles.map((t, i) => {
            const inner = (
              <>
                <span className="text-[20px] font-semibold tracking-[-0.03em]">{t.name}</span>
                <span className="grid gap-1">
                  <span className="text-[14px] text-muted">{t.what}</span>
                  <span className="ox-mono text-[12px] text-faint">{t.addr ? short(t.addr, 8, 6) : "listed on /method"}</span>
                </span>
              </>
            );
            return t.addr ? (
              <a key={t.name} href={explorerAddress(t.addr)} target="_blank" rel="noreferrer" className="ox-tile" data-pop style={{ ["--d" as string]: i }}>
                {inner}
              </a>
            ) : (
              <Link key={t.name} href="/method#feeds" className="ox-tile" data-pop style={{ ["--d" as string]: i }}>
                {inner}
              </Link>
            );
          })}
        </div>
        <div className="mt-10 grid gap-px bg-line md:grid-cols-2 lg:grid-cols-4">
          {[
            ["Anyone", POWERS[0]],
            ["Nobody", POWERS[1]],
            ["The recorder", POWERS[3]],
            ["The team", POWERS[4]],
          ].map(([who, what], i) => (
            <div key={who} className="grid content-start gap-3 bg-panel p-6" data-reveal style={{ ["--d" as string]: i }}>
              <span className="ox-label text-lime">{who}</span>
              <p className="text-[15px] leading-6 text-muted">{what}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-black" aria-labelledby="s05">
        <div className="ox-wrap ox-sec ox-sechead">
          <p className="ox-kicker" data-reveal>
            05
          </p>
          <h2 id="s05" className="ox-h2" data-reveal>
            Facts from the chain
          </h2>
          <div className="mt-6" data-reveal>
            <Suspense fallback={<div className="ox-quote h-[360px]" />}>
              <LiveFacts />
            </Suspense>
          </div>
        </div>
      </section>

      <section className="ox-wrap ox-sec ox-sechead" aria-labelledby="s06">
        <p className="ox-kicker" data-reveal>
          06
        </p>
        <h2 id="s06" className="ox-h2" data-reveal>
          Markets worth a look
        </h2>
        <div className="mt-6">
          <Suspense fallback={<div className="h-[700px]" />}>
            <LiveWatch />
          </Suspense>
        </div>
      </section>

      <section className="ox-wrap ox-sec ox-sechead" aria-labelledby="s07">
        <p className="ox-kicker" data-reveal>
          07
        </p>
        <h2 id="s07" className="ox-h2" data-reveal>
          FAQ
        </h2>
        <div className="mt-6">
          <Faq items={FAQ} />
        </div>
      </section>

      <section className="ox-rule mt-10" aria-labelledby="cta">
        <div className="ox-wrap grid justify-items-center gap-6 py-24 text-center">
          <h2 id="cta" className="ox-h2 max-w-[1000px]" data-reveal>
            Check a market yourself
          </h2>
          <p className="ox-lead max-w-[640px]" data-reveal>
            Open the board, pick a market, and read its oracle, pool and feed side by side. No wallet needed.
          </p>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center border-y border-line">
          <span className="h-px" />
          <Link href="/board" className="ox-btn min-w-[200px]">
            Open the board <span className="arr">→</span>
          </Link>
          <span className="h-px" />
        </div>
        <div className="h-24" />
      </section>
    </>
  );
}
