#!/usr/bin/env node
// ORADEX keeper: once an hour, records a reading of every watched market on OradexRecorder with recordMany(), in batches.
// It holds no special power: it pays gas like any other caller, and the recorder skips a market whose last reading against
// the same pool and feed is younger than its gap (50 minutes).
//
// Dry run (the default): reads the market list (data/markets.json), asks the recorder which markets are due, checks each
// batch with eth_call and eth_estimateGas and prints the plan. Nothing is signed or sent. Before the recorder is deployed the
// dry run executes the compiled recorder code at a virtual address (state override), so the plan is real.
//   node keeper/record-hourly.mjs
//   node keeper/record-hourly.mjs --recorder 0x…           (a deployed recorder other than src/config/contracts.ts)
// Sending (owner only):
//   ORADEX_KEEPER_KEY_PATH=/path/to/key.txt node keeper/record-hourly.mjs --send
// The key file holds one 0x-prefixed 64-hex private key of a wallet that only pays gas. The path is read only with --send.
// RPC: ORADEX_KEEPER_RPC_URL if set, otherwise the official Robinhood Chain RPC resolved over DNS-over-HTTPS.
// Schedule: run it hourly (cron, a systemd timer or a Coolify scheduled task); a run that finds nothing due exits quietly.
import { readFileSync } from "node:fs";
import { createWalletClient, decodeFunctionResult, encodeFunctionData, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { rpc as rhRpc } from "../scripts/rhrpc.mjs";

const here = (p) => new URL(p, import.meta.url);
const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const opt = (k) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : null);
const SEND = flag("send");
const BATCH = Number(opt("batch") ?? 10);
const RPC_URL = process.env.ORADEX_KEEPER_RPC_URL;
const rpc = RPC_URL
  ? async (method, params = []) => {
      const r = await fetch(RPC_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((x) => x.json());
      if (r.error) throw Object.assign(new Error(r.error.message), { data: r.error.data });
      return r.result;
    }
  : rhRpc;

// Upstream hiccups (HTML error pages, 5xx, 429) are retried; a contract revert is not.
const retry = async (fn) => {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const m = String(e?.message ?? e);
      if (i >= 4 || /revert|execution|TooSoon|Unknown|Pool|Feed/i.test(m)) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
};
const abi = JSON.parse(readFileSync(here("../src/lib/contracts/recorder-abi.json"), "utf8"));
const runtime = JSON.parse(readFileSync(here("../src/lib/contracts/runtime.json"), "utf8"));
const cfg = readFileSync(here("../src/config/contracts.ts"), "utf8");
const { markets } = JSON.parse(readFileSync(here("../data/markets.json"), "utf8"));
const deployed = /recorder: "(0x[0-9a-fA-F]{40})"/.exec(cfg)?.[1] ?? null;
const VIRTUAL = "0x000000000000000000000000000000000000d0d0";
const recorder = (opt("recorder") ?? deployed ?? "").toLowerCase();
const live = /^0x[0-9a-f]{40}$/.test(recorder);
const target = live ? recorder : VIRTUAL;
const override = live ? undefined : { [VIRTUAL]: { code: runtime.runtime } };
const ZERO = "0x0000000000000000000000000000000000000000";

if (SEND && !live) {
  console.error("--send needs a deployed recorder (src/config/contracts.ts DEPLOYED.recorder or --recorder).");
  process.exit(2);
}

const call = async (data, from) => {
  const params = [{ to: target, data, ...(from ? { from } : {}) }, "latest"];
  if (override) params.push(override);
  return retry(() => rpc("eth_call", params));
};
const read = async (fn, args) => decodeFunctionResult({ abi, functionName: fn, data: await call(encodeFunctionData({ abi, functionName: fn, args })) });

// One source set per market: its oracle's own pool (TWAP) or the pair's canonical pool, and the stock's standard feed.
const sets = markets.map((m) => ({ id: m.id, symbol: `${m.symbol}/${m.loanSymbol}`, pool: m.twap?.pool ?? m.pool?.address ?? ZERO, feed: m.feed?.address ?? ZERO }));
const now = BigInt(Math.floor(Date.now() / 1000));
const due = [];
for (const s of sets) {
  const next = live ? await read("nextReadingAt", [s.id, s.pool, s.feed]) : 0n;
  if (next <= now) due.push(s);
}
console.log(`recorder ${live ? recorder : "not deployed: running the compiled code at a virtual address"}`);
console.log(`${sets.length} markets, ${due.length} due now, batches of ${BATCH}`);

let account = null;
let wallet = null;
if (SEND) {
  const path = process.env.ORADEX_KEEPER_KEY_PATH;
  if (!path) {
    console.error("ORADEX_KEEPER_KEY_PATH is not set.");
    process.exit(2);
  }
  const key = readFileSync(path, "utf8").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) {
    console.error("The key file must hold one 0x-prefixed 64-hex private key.");
    process.exit(2);
  }
  account = privateKeyToAccount(key);
  const chain = { id: 4663, name: "Robinhood Chain", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [RPC_URL ?? "https://rpc.mainnet.chain.robinhood.com"] } } };
  wallet = createWalletClient({ chain, account, transport: http(chain.rpcUrls.default.http[0]) });
}
const from = account?.address ?? "0x000000000000000000000000000000000000dEaD";

let totalGas = 0n;
let sent = 0;
for (let i = 0; i < due.length; i += BATCH) {
  const b = due.slice(i, i + BATCH);
  const data = encodeFunctionData({ abi, functionName: "recordMany", args: [b.map((s) => s.id), b.map((s) => s.pool), b.map((s) => s.feed)] });
  let recorded = null;
  let gas = null;
  try {
    recorded = decodeFunctionResult({ abi, functionName: "recordMany", data: await call(data, from) });
    const params = [{ to: target, data, from }, "latest"];
    if (override) params.push(override);
    gas = BigInt(await retry(() => rpc("eth_estimateGas", params)).catch(() => "0x0"));
  } catch (e) {
    console.log(`batch ${i / BATCH + 1}: eth_call reverted (${String(e.message ?? e).slice(0, 100)}); skipped`);
    continue;
  }
  totalGas += gas ?? 0n;
  console.log(`batch ${i / BATCH + 1}: ${b.map((s) => s.symbol).join(", ")} -> would record ${recorded}, ~${gas ? gas.toLocaleString("en-US") : "?"} gas`);
  if (SEND && recorded > 0n) {
    const hash = await wallet.sendTransaction({ to: target, data, gas: gas ? (gas * 13n) / 10n : undefined });
    console.log(`  sent ${hash}`);
    sent++;
  }
}
console.log(`${SEND ? `sent ${sent} transaction(s)` : "dry run: nothing sent"}; estimated gas for this run ${totalGas.toLocaleString("en-US")}`);
