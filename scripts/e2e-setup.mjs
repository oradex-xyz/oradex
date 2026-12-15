#!/usr/bin/env node
// Local end-to-end only. On an anvil fork of Robinhood Chain (chain id 4663): deploys the recorder (scripts/deploy-anvil.mjs)
// and prints JSON for scripts/e2e-browser.mjs. Refuses any RPC that is not on localhost. The address is deterministic for dev
// key 0 at nonce 0, so the site can be built for it beforehand.
//   node scripts/e2e-setup.mjs http://127.0.0.1:7321 > e2e.json
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const url = process.argv[2] ?? "http://127.0.0.1:7321";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error("local RPC only");
const chainId = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }) })
  .then((r) => r.json())
  .then((j) => Number(BigInt(j.result)));
if (chainId !== 4663) throw new Error(`expected chain id 4663, got ${chainId}`);
const d = JSON.parse(execFileSync("node", [fileURLToPath(new URL("./deploy-anvil.mjs", import.meta.url)), url], { encoding: "utf8" }).trim().split("\n").pop());
// anvil dev account 4: the visitor's wallet in the browser run (impersonated, so the browser never holds a key)
console.log(JSON.stringify({ ...d, anvil: url, wallet: "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65" }));
