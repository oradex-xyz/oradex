"use client";

import { useState } from "react";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { CONTRACTS, VIRTUAL_RECORDER, recorderLive } from "@/config/contracts";
import { explorerTx } from "@/config/brand";
import { RECORDER_ABI, RUNTIME } from "@/lib/abi";
import { explain, precheck, read, rpcCall, waitForReceipt } from "@/lib/client";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";

type Snapshot = { oraclePrice: bigint; twapTick: number; harmonicLiquidity: bigint; feedAnswer: bigint; feedUpdatedAt: bigint; feedDecimals: number; flags: number; l2Block: bigint };

/*
 * Record a reading of this market from your own wallet (gas only), or preview what a reading would hold. Before the recorder is
 * deployed the button stays disabled and the preview runs the compiled recorder with a read-only call at a virtual address.
 */
export function RecordPanel({ id, pool, feed }: { id: string; pool: string; feed: string }) {
  const w = useWallet();
  const modal = useWalletModal();
  const live = recorderLive();
  const [msg, setMsg] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const args = [id as `0x${string}`, pool as `0x${string}`, feed as `0x${string}`] as const;

  async function preview() {
    setBusy(true);
    setMsg(null);
    try {
      const data = encodeFunctionData({ abi: RECORDER_ABI, functionName: "read", args });
      const raw = live
        ? await rpcCall<`0x${string}`>("eth_call", [{ to: CONTRACTS.recorder, data }, "latest"])
        : await rpcCall<`0x${string}`>("eth_call", [{ to: VIRTUAL_RECORDER, data }, "latest", { [VIRTUAL_RECORDER]: { code: RUNTIME.runtime } }]);
      setSnap(decodeFunctionResult({ abi: RECORDER_ABI, functionName: "read", data: raw }) as unknown as Snapshot);
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  }

  async function record() {
    if (!live) return;
    if (!w.address) return modal.open();
    setBusy(true);
    setMsg(null);
    setHash(null);
    try {
      const next = await read<bigint>({ to: CONTRACTS.recorder, abi: RECORDER_ABI, fn: "nextReadingAt", args });
      const now = BigInt(Math.floor(Date.now() / 1000));
      if (next > now) {
        setMsg(`This market was recorded with the same pool and feed recently. The next reading is accepted at ${new Date(Number(next) * 1000).toISOString().slice(11, 16)} UTC.`);
        return;
      }
      const data = encodeFunctionData({ abi: RECORDER_ABI, functionName: "record", args });
      await precheck(w.address, CONTRACTS.recorder, data);
      setMsg("Confirm in your wallet…");
      const h = await w.sendTransaction({ to: CONTRACTS.recorder, data });
      setHash(h);
      setMsg("Sent. Waiting for the block…");
      const r = await waitForReceipt(h);
      setMsg(r.ok ? `Recorded in block ${r.blockNumber.toLocaleString("en-US")}. It appears in the readings list within a minute.` : "The transaction failed on chain.");
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4" data-testid="record-panel">
      <div className="flex flex-wrap gap-3">
        <button type="button" className="ox-btn" onClick={record} disabled={!live || busy} data-testid="record-btn" title={live ? undefined : "The recorder is not deployed yet"}>
          {live ? (w.address ? "Record a reading" : "Connect a wallet to record") : "Record (not deployed yet)"}
        </button>
        <button type="button" className="ox-btn ox-btn-ghost" onClick={preview} disabled={busy} data-testid="preview-btn">
          {busy ? "Reading…" : "Preview the reading"}
        </button>
      </div>
      <p className="text-[13px] text-muted">
        {live
          ? "Anyone can record; you pay only gas. The same market, pool and feed can be recorded once per 50 minutes."
          : "The preview runs the exact compiled recorder against the live chain with a read-only call. Nothing is sent and no wallet is needed."}
      </p>
      {snap ? (
        <dl className="ox-kv four" data-testid="preview-result">
          <div>
            <dt className="ox-label">Flags</dt>
            <dd className="ox-mono m-0">
              {snap.flags} of 7 ({snap.flags & 1 ? "oracle" : "-"}, {snap.flags & 2 ? "pool" : "-"}, {snap.flags & 4 ? "feed" : "-"})
            </dd>
          </div>
          <div>
            <dt className="ox-label">Oracle price (raw, 1e36 scale)</dt>
            <dd className="ox-mono m-0 break-all text-[12px]">{snap.oraclePrice.toString()}</dd>
          </div>
          <div>
            <dt className="ox-label">Pool average tick</dt>
            <dd className="ox-mono m-0">{String(snap.twapTick)}</dd>
          </div>
          <div>
            <dt className="ox-label">Feed answer</dt>
            <dd className="ox-mono m-0">
              {(Number(snap.feedAnswer) / 10 ** Number(snap.feedDecimals)).toFixed(4)} · L2 block {snap.l2Block.toString()}
            </dd>
          </div>
        </dl>
      ) : null}
      {msg ? (
        <p className="text-[14px] text-muted" data-testid="record-status">
          {msg}
        </p>
      ) : null}
      {hash ? (
        <a className="ox-link ox-mono w-fit text-[13px]" href={explorerTx(hash)} target="_blank" rel="noreferrer">
          {hash}
        </a>
      ) : null}
    </div>
  );
}
