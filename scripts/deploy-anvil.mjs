#!/usr/bin/env node
// Local chain only: deploys OradexRecorder on an anvil fork of Robinhood Chain (anvil --fork-url <mainnet RPC> --port 7321),
// with the mainnet constructor arguments and the exact creation code the site ships (src/lib/contracts/bytecode.json), so the
// recorder reads the real Morpho, pool factory, pools and feeds of the fork. Prints JSON (address, deploy tx, block, gas).
// Uses anvil's well-known public dev key 0; refuses any RPC that is not on localhost.
//   node scripts/deploy-anvil.mjs http://127.0.0.1:7321
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { readFileSync } from "node:fs";

const url = process.argv[2] ?? "http://127.0.0.1:7321";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error("local RPC only");
const KEY0 = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"; // printed by anvil itself
const chain = { id: 4663, name: "anvil-4663", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [url] } } };
const account = privateKeyToAccount(KEY0);
const pub = createPublicClient({ chain, transport: http(url) });
const wallet = createWalletClient({ chain, transport: http(url), account });
const art = (f) => JSON.parse(readFileSync(new URL(`../src/lib/contracts/${f}`, import.meta.url), "utf8"));
const data = art("bytecode.json").OradexRecorder + art("runtime.json").args.slice(2);
const hash = await wallet.sendTransaction({ data, gas: 3_000_000n });
const r = await pub.waitForTransactionReceipt({ hash });
if (r.status !== "success") throw new Error("OradexRecorder deploy failed");
console.log(JSON.stringify({ recorder: r.contractAddress.toLowerCase(), deployTx: hash, deployBlock: Number(r.blockNumber), deployGas: Number(r.gasUsed) }));
