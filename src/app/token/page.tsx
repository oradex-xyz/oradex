import { BRAND, TOKEN, buyUrl, chartUrl } from "@/config/brand";
import { CaPill } from "@/components/site/CaPill";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/token",
  title: `${BRAND.symbol}, the ${BRAND.name} token | ${BRAND.name}`,
  description: `${BRAND.symbol} is the ${BRAND.name} token on Robinhood Chain. Nothing on the site needs it; token features are a concept.`,
});

export default function TokenPage() {
  const chart = chartUrl(BRAND.ca);
  return (
    <>
      <PageHead kicker="Token" title={`${BRAND.symbol}`} muted={`The ${BRAND.name} token.`}>
        <p>Nothing on this site needs it. The board, the market pages and recording a reading are free apart from gas, with or without {BRAND.symbol}.</p>
      </PageHead>
      <div className="ox-wrap grid gap-12 pb-24">
        <section className="grid max-w-[720px] gap-4" data-reveal>
          <h2 className="ox-h3">Address</h2>
          <CaPill testid="token-ca" />
          <p className="text-[15px] text-muted">
            {TOKEN.isLive
              ? "This is the only address. The team never sends direct messages first; check the address here before you trade."
              : "Not launched yet. Until an address appears here, any token claiming to be this one is not."}
          </p>
          {TOKEN.isLive ? (
            <div className="flex flex-wrap gap-3">
              <a className="ox-btn" href={buyUrl()} target="_blank" rel="noreferrer">
                Trade <span className="arr">↗</span>
              </a>
              {chart ? (
                <a className="ox-btn ox-btn-ghost" href={chart} target="_blank" rel="noreferrer">
                  Chart on DEXTools <span className="arr">↗</span>
                </a>
              ) : null}
            </div>
          ) : null}
        </section>
        <section className="grid gap-6" data-reveal>
          <h2 className="ox-h3">Token features (Concept)</h2>
          <ul className="grid gap-px bg-line md:grid-cols-2">
            <li className="grid gap-2 bg-panel p-6">
              <span className="text-[20px] font-semibold tracking-[-0.03em]">Deviation alerts</span>
              <span className="text-[15px] text-muted">A notice when a market&apos;s oracle drifts from its feed or pool past your threshold, paid in {BRAND.symbol}. Not built.</span>
            </li>
            <li className="grid gap-2 bg-panel p-6">
              <span className="text-[20px] font-semibold tracking-[-0.03em]">Data API</span>
              <span className="text-[15px] text-muted">Readings and board history over an API paid in {BRAND.symbol}. Not built; /api/board is free today.</span>
            </li>
          </ul>
          <p className="text-[14px] text-muted">A concept is an idea, not a promise. {BRAND.symbol} carries no claim on fees, revenue or anything the site does.</p>
        </section>
      </div>
    </>
  );
}
