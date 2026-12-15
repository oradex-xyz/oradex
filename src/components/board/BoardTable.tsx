"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Board, Row } from "@/lib/server/board";
import type { Kind, Status } from "@/lib/oracle";
import { age, pct, usd, usdShort } from "@/lib/format";
import { StatusChip, STATUS_WORD } from "@/components/board/StatusChip";

const KINDS: { v: Kind | "all"; label: string }[] = [
  { v: "all", label: "All oracles" },
  { v: "chainlink", label: "Chainlink feed" },
  { v: "twap", label: "Pool TWAP" },
  { v: "unknown", label: "Unknown" },
];
const STATUSES: (Status | "all")[] = ["all", "red", "amber", "green"];
type SortKey = "status" | "gap" | "age" | "supply" | "symbol";

const tone = (v: number | null, warn = 1, bad = 5) => (v === null ? "text-faint" : Math.abs(v) >= bad ? "ox-bad" : Math.abs(v) >= warn ? "ox-warn" : "");
const ageTone = (r: Row) => (r.live.feedAge !== null && r.feedHeartbeat !== null && r.live.feedAge > r.feedHeartbeat + 3600 ? "ox-warn" : "");

/*
 * The board: one row per market. Table from 1280 px; cards below that (no sideways scrolling). Filters by oracle class and
 * status, sort by status, gap, feed age, supply or name.
 */
export function BoardTable({ board, initialKind }: { board: Board; initialKind: string | null }) {
  const [kind, setKind] = useState<Kind | "all">(KINDS.some((k) => k.v === initialKind) ? (initialKind as Kind) : "all");
  const [status, setStatus] = useState<Status | "all">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("status");
  const rows = useMemo(() => {
    const order = { red: 0, amber: 1, grey: 2, green: 3 } as const;
    const s = q.trim().toUpperCase();
    return board.rows
      .filter((r) => (kind === "all" || r.kind === kind) && (status === "all" || r.live.status === status) && (!s || r.symbol.includes(s) || r.id.toUpperCase().includes(s) || r.loanSymbol.includes(s)))
      .sort((a, b) => {
        if (sort === "symbol") return a.symbol.localeCompare(b.symbol);
        if (sort === "gap") return Math.abs(b.live.oracleVsFeed ?? -1) - Math.abs(a.live.oracleVsFeed ?? -1);
        if (sort === "age") return (b.live.feedAge ?? -1) - (a.live.feedAge ?? -1);
        if (sort === "supply") return (b.live.supplyUsd ?? -1) - (a.live.supplyUsd ?? -1);
        return order[a.live.status] - order[b.live.status] || Math.abs(b.live.oracleVsFeed ?? 0) - Math.abs(a.live.oracleVsFeed ?? 0);
      });
  }, [board.rows, kind, status, q, sort]);

  const th = (k: SortKey | null, label: string, right = false) => (
    <th className={right ? "text-right" : undefined} aria-sort={k && sort === k ? "descending" : undefined}>
      {k ? (
        <button type="button" className={`uppercase tracking-[0.08em] ${sort === k ? "text-lime" : "hover:text-ink"}`} onClick={() => setSort(k)}>
          {label}
        </button>
      ) : (
        label
      )}
    </th>
  );

  return (
    <section className="ox-wrap grid gap-6 pb-24" data-testid="board">
      <div className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-4" data-testid="board-counts">
        {(["red", "amber", "green"] as const).map((s) => (
          <button key={s} type="button" onClick={() => setStatus(status === s ? "all" : s)} className={`grid gap-2 bg-panel p-5 text-left transition-colors hover:bg-panel2 ${status === s ? "outline outline-1 outline-lime" : ""}`} aria-pressed={status === s}>
            <span className="ox-num text-[44px] leading-none">{board.counts[s]}</span>
            <StatusChip status={s} />
          </button>
        ))}
        <div className="grid gap-1 bg-panel p-5 text-[13px] text-muted">
          <span>Read at block {board.block.toLocaleString("en-US")}</span>
          <span>{new Date(board.readAt * 1000).toISOString().slice(11, 16)} UTC, refreshed every minute</span>
          <span>USDG {usd(board.loanUsd.USDG)} · ETH {usd(board.loanUsd.WETH)} (Chainlink)</span>
          {board.newMarketsSinceSnapshot ? <span className="ox-warn">{board.newMarketsSinceSnapshot} lending markets created since the snapshot are not listed yet</span> : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {KINDS.map((k) => (
          <button key={k.v} type="button" onClick={() => setKind(k.v)} className={`ox-chip ${kind === k.v ? "green" : "grey"} cursor-pointer px-3 py-2`} aria-pressed={kind === k.v}>
            {k.label}
          </button>
        ))}
        <span className="mx-2 hidden h-6 w-px bg-line2 sm:block" />
        {STATUSES.map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)} className={`ox-chip ${status === s ? "green" : "grey"} cursor-pointer px-3 py-2`} aria-pressed={status === s}>
            {s === "all" ? "Any status" : STATUS_WORD[s]}
          </button>
        ))}
        <input className="ox-input ml-auto h-10 min-h-0 w-full sm:w-[220px]" placeholder="Search symbol or id" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search markets" />
      </div>

      <p className="text-[13px] text-muted" data-testid="board-shown">
        {rows.length} of {board.rows.length} markets shown. Prices in USD: oracle and pool converted with the loan token&apos;s Chainlink feed.
      </p>

      <table className="ox-table hidden xl:table" data-testid="board-table">
        <thead>
          <tr>
            {th("symbol", "Market")}
            {th(null, "Oracle")}
            {th(null, "Oracle price", true)}
            {th(null, "Pool avg", true)}
            {th(null, "Feed", true)}
            {th("gap", "Oracle vs feed", true)}
            {th(null, "Pool vs feed", true)}
            {th("age", "Feed age", true)}
            {th("supply", "Supply", true)}
            {th("status", "Status")}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-testid="board-row">
              <td>
                <Link href={`/market/${r.id}`} className="font-semibold hover:text-lime">
                  {r.symbol}
                  <span className="text-muted"> / {r.loanSymbol}</span>
                </Link>
                <span className="block font-mono text-[11px] text-faint">LLTV {(Number(r.lltv) / 1e16).toFixed(1)}%</span>
              </td>
              <td className="text-[13px] text-muted">{r.kind === "chainlink" ? "Chainlink feed" : r.kind === "twap" ? "Pool TWAP" : "Unknown"}</td>
              <td className="ox-mono text-right">{usd(r.live.oracleUsd)}</td>
              <td className="ox-mono text-right">{r.pool ? usd(r.live.poolTwapUsd) : <span className="text-faint">no pool</span>}</td>
              <td className="ox-mono text-right">{r.feedName ? usd(r.live.feedUsd) : <span className="text-faint">no feed</span>}</td>
              <td className={`ox-mono text-right ${tone(r.live.oracleVsFeed)}`}>{pct(r.live.oracleVsFeed)}</td>
              <td className={`ox-mono text-right ${tone(r.live.poolVsFeed, 2, 10)}`}>{pct(r.live.poolVsFeed)}</td>
              <td className={`ox-mono text-right ${ageTone(r)}`}>{age(r.live.feedAge)}</td>
              <td className="ox-mono text-right">{usdShort(r.live.supplyUsd)}</td>
              <td>
                <StatusChip status={r.live.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="grid grid-cols-1 gap-px bg-line md:grid-cols-2 xl:hidden" data-testid="board-cards">
        {rows.map((r) => (
          <li key={r.id} className="bg-panel">
            <Link href={`/market/${r.id}`} className="grid gap-4 p-5 transition-colors hover:bg-panel2">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="text-[20px] font-semibold tracking-[-0.03em]">
                    {r.symbol}
                    <span className="text-muted"> / {r.loanSymbol}</span>
                  </span>
                  <span className="block text-[12px] text-faint">{r.kind === "chainlink" ? "Chainlink feed" : r.kind === "twap" ? "Pool TWAP" : "Unknown oracle"}</span>
                </span>
                <StatusChip status={r.live.status} />
              </div>
              <dl className="grid grid-cols-3 gap-3 text-[13px]">
                <div className="min-w-0">
                  <dt className="ox-label text-[10px]">Oracle</dt>
                  <dd className="ox-mono m-0 truncate">{usd(r.live.oracleUsd)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="ox-label text-[10px]">Pool avg</dt>
                  <dd className="ox-mono m-0 truncate">{r.pool ? usd(r.live.poolTwapUsd) : "no pool"}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="ox-label text-[10px]">Feed</dt>
                  <dd className="ox-mono m-0 truncate">{r.feedName ? usd(r.live.feedUsd) : "no feed"}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="ox-label text-[10px]">Gap</dt>
                  <dd className={`ox-mono m-0 ${tone(r.live.oracleVsFeed)}`}>{pct(r.live.oracleVsFeed)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="ox-label text-[10px]">Feed age</dt>
                  <dd className={`ox-mono m-0 ${ageTone(r)}`}>{age(r.live.feedAge)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="ox-label text-[10px]">Supply</dt>
                  <dd className="ox-mono m-0">{usdShort(r.live.supplyUsd)}</dd>
                </div>
              </dl>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length === 0 ? <p className="text-muted">No market matches these filters.</p> : null}
    </section>
  );
}
