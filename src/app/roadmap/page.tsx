import { BRAND } from "@/config/brand";
import { recorderLive } from "@/config/contracts";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/roadmap",
  title: "Roadmap: what is built and what is planned | ORADEX",
  description: "What ORADEX does today, what it needs to call its first stage done, and what is planned next. Planned means not built.",
});

type Item = { what: string; state: "Built" | "Waiting" | "Planned" | "Concept"; note: string };

export default function RoadmapPage() {
  const stage1: Item[] = [
    { what: "Board of every stock-token market", state: "Built", note: "Oracle, pool and feed read live in one block, with gaps, feed ages and status rules." },
    { what: "Market page", state: "Built", note: "24-hour chart of the three prices, cost to move the pool 10%, sources and readings." },
    { what: "Read a TWAP market now", state: "Built", note: "One click in the browser, no wallet: oracle price(), pool observe() and the feed, plus the recorder's own read()." },
    { what: "OradexRecorder contract", state: recorderLive() ? "Built" : "Waiting", note: recorderLive() ? "Deployed and source-verified on the explorer; anyone can record a reading." : "Written and tested on a mainnet fork; deployment is the owner's step." },
    { what: "Hourly keeper", state: "Waiting", note: recorderLive() ? "Script written (dry run by default); not running yet. It starts once its wallet is funded and the interval is set." : "Script written (dry run by default); it starts after the recorder is deployed and funded." },
    { what: "Stage 1 done when", state: "Waiting", note: "Every watched market has an hourly reading for at least 7 days, and at least one reading comes from a wallet outside the team." },
  ];
  const stage2: Item[] = [
    { what: "Deviation alerts", state: "Planned", note: "A notice when an oracle and its feed or pool drift past a threshold you choose. Not built." },
    { what: `${BRAND.symbol} token features`, state: "Concept", note: `Alerts and a data API paid in ${BRAND.symbol}. A concept only; the board, market pages and recording stay free.` },
  ];
  const list = (items: Item[]) => (
    <ul className="grid gap-px bg-line">
      {items.map((i, n) => (
        <li key={i.what} className="grid gap-3 bg-panel p-6 md:grid-cols-[320px_120px_1fr] md:items-baseline" data-reveal style={{ ["--d" as string]: n }}>
          <span className="text-[20px] font-semibold tracking-[-0.03em]">{i.what}</span>
          <span className={`ox-chip w-fit ${i.state === "Built" ? "green" : i.state === "Waiting" ? "amber" : "grey"}`}>{i.state}</span>
          <span className="text-[15px] leading-6 text-muted">{i.note}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <PageHead kicker="Roadmap" title="Built now." muted="Planned next.">
        <p>Planned means not built. Nothing below is promised by a date.</p>
      </PageHead>
      <div className="ox-wrap grid gap-14 pb-24">
        <section className="grid gap-6">
          <h2 className="ox-h3">Stage 1</h2>
          {list(stage1)}
        </section>
        <section className="grid gap-6">
          <h2 className="ox-h3">Stage 2</h2>
          {list(stage2)}
        </section>
      </div>
    </>
  );
}
