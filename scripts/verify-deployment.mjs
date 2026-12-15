#!/usr/bin/env node
// Checks an OradexRecorder deployment against this repository, using only the chain:
//   node scripts/verify-deployment.mjs --recorder 0x… --tx 0x…
// 1. chain id is 4663; 2. the creation transaction carries this repository's compiled OradexRecorder bytecode followed by
// constructor arguments, and created exactly that address; 3. the arguments equal src/config/contracts.ts PARAMS and read back
// from the contract; 4. the deployed runtime code equals the runtime this repository computes (src/lib/contracts/runtime.json);
// 5. read() of the pool-average market answers with all three sources.
// RPC: VERIFY_RPC_URL if set (any URL), otherwise the official Robinhood Chain RPC resolved over DNS-over-HTTPS.
// Exit code 0 only when every check passes.
import { readFileSync } from "node:fs";
import { decodeAbiParameters, decodeFunctionResult, encodeFunctionData, getAddress, keccak256 } from "viem";
import { rpc as rhRpc } from "./rhrpc.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, all) => (v.startsWith("--") ? [...acc, [v.slice(2), all[i + 1]]] : acc), []));
const URL_ = process.env.VERIFY_RPC_URL;
const rpc = URL_
  ? async (method, params = []) => {
      const r = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((x) => x.json());
      if (r.error) throw new Error(r.error.message);
      return r.result;
    }
  : rhRpc;
const art = JSON.parse(readFileSync(new URL("../src/lib/contracts/bytecode.json", import.meta.url)));
const runtime = JSON.parse(readFileSync(new URL("../src/lib/contracts/runtime.json", import.meta.url)));
const abi = JSON.parse(readFileSync(new URL("../src/lib/contracts/recorder-abi.json", import.meta.url)));
const cfg = readFileSync(new URL("../src/config/contracts.ts", import.meta.url), "utf8");
const want = {
  morpho: /morpho: "(0x[0-9a-fA-F]{40})"/.exec(cfg)[1].toLowerCase(),
  v3Factory: /v3Factory: "(0x[0-9a-fA-F]{40})"/.exec(cfg)[1].toLowerCase(),
  blockSource: /blockSource: "(0x[0-9a-fA-F]{40})"/.exec(cfg)[1].toLowerCase(),
  twapWindow: BigInt(/twapWindow: (\d+)/.exec(cfg)[1]),
  minGap: BigInt(/minGap: (\d+)/.exec(cfg)[1]),
  readGas: BigInt(/readGas: (\d+)/.exec(cfg)[1]),
};
const MARKET = "0xbe3a53552a5600381ca1d858cc425a2601becbd77c43c753698890a22adbbb0d";
const POOL = "0xd4eb21209c4d6093f80b5b84f5c45cc093ea14a3";
const FEED = "0x379ec4f7c378f34a1b47e4f3cbebcbac3e8e9f15";

let failed = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
};
const recorder = args.recorder && getAddress(args.recorder);
if (!recorder || !args.tx) {
  console.log("usage: verify-deployment.mjs --recorder 0x… --tx 0x…");
  process.exit(2);
}
const read = async (fn, a = []) => decodeFunctionResult({ abi, functionName: fn, data: await rpc("eth_call", [{ to: recorder, data: encodeFunctionData({ abi, functionName: fn, args: a }) }, "latest"]) });

const chainId = Number(BigInt(await rpc("eth_chainId")));
check("chain id 4663 (Robinhood Chain)", chainId === 4663, `got ${chainId}`);
const deployed = (await rpc("eth_getCode", [recorder, "latest"])) ?? "0x";
check("OradexRecorder has code", deployed.length > 2);
const tx = await rpc("eth_getTransactionByHash", [args.tx]);
const rc = await rpc("eth_getTransactionReceipt", [args.tx]);
check("creation tx created this address", !!rc && rc.status === "0x1" && rc.contractAddress && getAddress(rc.contractAddress) === recorder, rc?.contractAddress ?? "no receipt");
if (rc) console.log(`      deploy gas used (receipt): ${Number(BigInt(rc.gasUsed)).toLocaleString("en-US")}`);
const code = art.OradexRecorder.toLowerCase();
const input = (tx?.input ?? "").toLowerCase();
check("creation bytecode equals this repository's OradexRecorder", input.startsWith(code), `${(code.length - 2) / 2} bytes compiled`);
if (input.startsWith(code)) {
  const [m, f, b, w, g, r] = decodeAbiParameters(
    [{ type: "address" }, { type: "address" }, { type: "address" }, { type: "uint32" }, { type: "uint32" }, { type: "uint32" }],
    `0x${input.slice(code.length)}`,
  );
  check(
    "constructor arguments equal src/config/contracts.ts",
    m.toLowerCase() === want.morpho && f.toLowerCase() === want.v3Factory && b.toLowerCase() === want.blockSource && BigInt(w) === want.twapWindow && BigInt(g) === want.minGap && BigInt(r) === want.readGas,
    `${m} ${f} ${b} ${w} ${g} ${r}`,
  );
}
const back = {
  morpho: String(await read("MORPHO")).toLowerCase(),
  v3Factory: String(await read("V3_FACTORY")).toLowerCase(),
  blockSource: String(await read("BLOCK_SOURCE")).toLowerCase(),
  twapWindow: BigInt(await read("TWAP_WINDOW")),
  minGap: BigInt(await read("MIN_GAP")),
  readGas: BigInt(await read("READ_GAS")),
};
check("parameters read back from the contract", Object.entries(want).every(([k, v]) => back[k] === v), JSON.stringify(back, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
check("runtime code equals this repository's computed runtime", keccak256(deployed) === runtime.runtimeKeccak, keccak256(deployed));
try {
  const s = await read("read", [MARKET, POOL, FEED]);
  check("read() of the pool-average NVDA market answers oracle, pool and feed", Number(s.flags) === 7, `flags ${s.flags}, tick ${s.twapTick}`);
} catch (e) {
  check("read() of the pool-average NVDA market answers oracle, pool and feed", false, String(e.message ?? e).slice(0, 120));
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
