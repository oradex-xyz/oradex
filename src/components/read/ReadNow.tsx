"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { explorerAddress } from "@/config/brand";
import { LOAN_USD_FEED, MORPHO } from "@/config/chainfacts";
import { VIRTUAL_RECORDER } from "@/config/contracts";
import { READ_NOW_EVENT } from "@/components/site/Announce";
import { RECORDER_ABI, RUNTIME } from "@/lib/abi";
import { rpcBatchLoose } from "@/lib/client";
import { age, pct, short, usd } from "@/lib/format";
import { decodeMarket, decodeRound, marketCalls, type IndexedMarket } from "@/lib/oracle";

type Result = {
  block: number;
  at: number;
  oracleUsd: number | null;
  poolTwapUsd: number | null;
  poolSpotUsd: number | null;
  feedUsd: number | null;
  feedAge: number | null;
  oracleVsFeed: number | null;
  oracleVsPool: number | null;
  recorder: { flags: number; twapTick: number; oracleMatches: boolean } | null;
  failed: string[];
};

/*
 * "Read a TWAP market now": one click, no wallet. The browser itself sends the reads (through the site relay, which only passes
 * these read shapes) and decodes them with the same code the server uses:
 *   Morpho market(), the oracle's price(), the pool's slot0() + token0() + observe([window, 0]), the stock feed and the loan
 *   token's USD feed, and the recorder's own read() run with its compiled code at a virtual address (state override), which
 *   sends nothing and needs no deployment.
 * Reference layout: the full-width bar under the hero; it opens this panel in place.
 */
export function ReadNow({ market }: { market: IndexedMarket }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const on = () => location.hash === "#read-now" && setOpen(true);
    const open = () => setOpen(true);
    const raf = requestAnimationFrame(on);
    addEventListener("hashchange", on);
    addEventListener(READ_NOW_EVENT, open);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("hashchange", on);
      removeEventListener(READ_NOW_EVENT, open);
    };
  }, []);

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      const calls = marketCalls(market, MORPHO);
      const loanFeed = LOAN_USD_FEED[market.loan.toLowerCase()];
      const pool = market.twap?.pool ?? market.pool?.address ?? "0x0000000000000000000000000000000000000000";
      const feed = market.feed?.address ?? "0x0000000000000000000000000000000000000000";
      const recData = encodeFunctionData({ abi: RECORDER_ABI, functionName: "read", args: [market.id as `0x${string}`, pool as `0x${string}`, feed as `0x${string}`] });
      const answers = await rpcBatchLoose([
        { method: "eth_blockNumber", params: [] },
        ...calls.map((c) => ({ method: "eth_call", params: [c, "latest"] })),
        { method: "eth_call", params: [{ to: loanFeed, data: "0xfeaf968c" }, "latest"] },
        { method: "eth_call", params: [{ to: VIRTUAL_RECORDER, data: recData }, "latest", { [VIRTUAL_RECORDER]: { code: RUNTIME.runtime } }] },
      ]);
      const now = Math.floor(Date.now() / 1000);
      const hex = (v: unknown) => (typeof v === "string" ? v : null);
      const loan = decodeRound(hex(answers[8]));
      const loanUsd = loan ? Number(loan.answer) / 1e8 : null;
      const x = decodeMarket(market, answers.slice(1, 8).map(hex), loanUsd, now);
      let recorder: Result["recorder"] = null;
      const r = hex(answers[9]);
      if (r && r.length > 2) {
        const s = decodeFunctionResult({ abi: RECORDER_ABI, functionName: "read", data: r as `0x${string}` }) as { oraclePrice: bigint; twapTick: number; flags: number };
        recorder = { flags: Number(s.flags), twapTick: Number(s.twapTick), oracleMatches: x.oracleRaw !== null && s.oraclePrice.toString() === x.oracleRaw };
      }
      const names = ["block", "lending market()", "oracle price()", "feed latestRoundData()", "pool slot0()", "pool liquidity()", "pool token0()", "pool observe()", "loan token USD feed", "recorder read()"];
      const failed = answers.map((a, i) => (a === null ? names[i] : null)).filter((v): v is string => v !== null);
      setRes({
        block: typeof answers[0] === "string" ? Number(BigInt(answers[0])) : 0,
        at: now,
        oracleUsd: x.oracleUsd,
        poolTwapUsd: x.poolTwapUsd,
        poolSpotUsd: x.poolSpotUsd,
        feedUsd: x.feedUsd,
        feedAge: x.feedAge,
        oracleVsFeed: x.oracleVsFeed,
        oracleVsPool: x.oracleVsPool,
        recorder,
        failed,
      });
    } catch {
      setErr("The chain could not be reached just now. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="read-now" className="scroll-mt-16">
      <button
        type="button"
        className="ox-bar"
        aria-expanded={open}
        aria-controls="read-now-panel"
        onClick={() => {
          setOpen(true);
          if (!res && !busy) void run();
          else if (open) setOpen(false);
        }}
        data-testid="read-now-bar"
      >
        <span>Read a TWAP market now</span>
        <span className="arr text-[44px] leading-none" aria-hidden="true">
          ↗
        </span>
      </button>
      <div id="read-now-panel" className={`ox-tabbody ${open ? "open" : ""}`}>
        <div>
          <div className="ox-wrap grid gap-6 py-10" data-testid="read-now-panel">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="grid gap-2">
                <p className="ox-label">
                  {market.symbol} / {market.loanSymbol} · market {short(market.id, 8, 6)} · oracle reads a {Math.round((market.twap?.window ?? 1800) / 60)}-minute pool average
                </p>
                <p className="ox-body max-w-[760px]">
                  Your browser sends every read itself, with no wallet and no transaction. The last read runs the OradexRecorder code against the live chain through a read-only call, so you see what a recorded reading would hold.
                </p>
              </div>
              <button type="button" className="ox-btn" onClick={run} disabled={busy} data-testid="read-now-run">
                {busy ? "Reading…" : res ? "Read again" : "Read now"} <span className="arr">→</span>
              </button>
            </div>
            {err ? <p className="ox-bad text-[15px]">{err}</p> : null}
            {res ? (
              <>
                <dl className="ox-kv four" data-testid="read-now-result">
                  <div>
                    <dt className="ox-label">Oracle price</dt>
                    <dd className="ox-num m-0 text-[32px]">{usd(res.oracleUsd)}</dd>
                    <span className="text-[13px] text-muted">
                      price() of{" "}
                      <a className="ox-link" href={explorerAddress(market.oracle)} target="_blank" rel="noreferrer">
                        {short(market.oracle)}
                      </a>
                    </span>
                  </div>
                  <div>
                    <dt className="ox-label">Pool average</dt>
                    <dd className="ox-num m-0 text-[32px]">{usd(res.poolTwapUsd)}</dd>
                    <span className="text-[13px] text-muted">spot now {usd(res.poolSpotUsd)}</span>
                  </div>
                  <div>
                    <dt className="ox-label">Reference feed</dt>
                    <dd className="ox-num m-0 text-[32px]">{usd(res.feedUsd)}</dd>
                    <span className="text-[13px] text-muted">updated {age(res.feedAge)} ago</span>
                  </div>
                  <div>
                    <dt className="ox-label">Gaps</dt>
                    <dd className="ox-num m-0 text-[32px]">{pct(res.oracleVsFeed)}</dd>
                    <span className="text-[13px] text-muted">oracle vs feed · oracle vs pool {pct(res.oracleVsPool, 3)}</span>
                  </div>
                </dl>
                <p className="text-[14px] text-muted" data-testid="read-now-recorder">
                  Block {res.block.toLocaleString("en-US")}.{" "}
                  {res.recorder
                    ? `The recorder's read() returned flags ${res.recorder.flags} of 7 (oracle, pool, feed) and pool tick ${res.recorder.twapTick}; its oracle price ${res.recorder.oracleMatches ? "matches" : "differs from"} the direct read.`
                    : "The recorder's read() did not answer through this RPC; the direct reads above stand on their own."}
                  {res.failed.length ? ` Not answered: ${res.failed.join(", ")}.` : ""} A small gap is normal and a calm reading is not a safety guarantee.
                </p>
                <Link href={`/market/${market.id}`} className="ox-link w-fit text-[15px]">
                  Open this market: 24-hour chart and the cost to move its pool →
                </Link>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
