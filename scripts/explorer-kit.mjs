#!/usr/bin/env node
// Writes the Blockscout verification kit for OradexRecorder to ../referensi/explorer/ (format: tools/explorer-verify in the
// owner's workspace): a standard JSON input with src/OradexRecorder.sol and the exact compiler settings of foundry.toml,
// VERIFY.txt, and the constructor arguments (from src/lib/contracts/runtime.json before deploy; from the creation tx after).
//   node scripts/explorer-kit.mjs                         (before deploy: JSON + args + VERIFY.txt with the address to fill)
//   node scripts/explorer-kit.mjs --recorder 0x… --tx 0x… (after deploy: address, args read from the creation tx)
// With --solc <path> it also compiles the JSON and checks the creation code equals src/lib/contracts/bytecode.json.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, all) => (v.startsWith("--") ? [...acc, [v.slice(2), all[i + 1]]] : acc), []));
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = args.out ? `${args.out.replace(/\/$/, "")}/` : here("../../referensi/explorer/");
mkdirSync(out, { recursive: true });
const input = {
  language: "Solidity",
  sources: { "src/OradexRecorder.sol": { content: readFileSync(here("../contracts/src/OradexRecorder.sol"), "utf8") } },
  settings: {
    optimizer: { enabled: true, runs: 500 },
    evmVersion: "cancun",
    metadata: { bytecodeHash: "none", appendCBOR: false },
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } },
  },
};
writeFileSync(`${out}OradexRecorder.json`, JSON.stringify(input, null, 1));
const art = JSON.parse(readFileSync(here("../src/lib/contracts/bytecode.json"), "utf8")).OradexRecorder.toLowerCase();
if (args.solc) {
  const res = JSON.parse(execFileSync(args.solc, ["--standard-json"], { input: JSON.stringify(input), maxBuffer: 64 << 20 }).toString());
  const code = `0x${res.contracts["src/OradexRecorder.sol"].OradexRecorder.evm.bytecode.object}`.toLowerCase();
  console.log(code === art ? "PASS standard JSON compiles to the repository's creation code" : "FAIL creation code differs");
  if (code !== art) process.exit(1);
}
let address = "(fill in after deploy: node scripts/explorer-kit.mjs --recorder 0x… --tx 0x…)";
let enc = JSON.parse(readFileSync(here("../src/lib/contracts/runtime.json"), "utf8")).args.slice(2);
if (args.recorder && args.tx) {
  const { rpc } = await import("./rhrpc.mjs");
  const tx = await rpc("eth_getTransactionByHash", [args.tx]);
  const input0 = tx.input.toLowerCase();
  if (!input0.startsWith(art)) throw new Error("creation tx does not carry this repository's bytecode");
  enc = input0.slice(art.length);
  address = args.recorder;
}
writeFileSync(`${out}OradexRecorder.args.txt`, enc);
writeFileSync(
  `${out}VERIFY.txt`,
  [
    "OradexRecorder verification kit (Robinhood Chain 4663) for Blockscout",
    "Compiler: v0.8.30+commit.73712a01",
    "Optimizer: enabled, 500 runs; EVM version cancun; metadata bytecodeHash none, no CBOR",
    "",
    "OradexRecorder",
    `  Address:              ${address}`,
    "  Contract (file:name): src/OradexRecorder.sol:OradexRecorder",
    "  Standard JSON input:  OradexRecorder.json",
    "  License:              MIT",
    `  Constructor args:     OradexRecorder.args.txt (${enc.length / 2} bytes, ABI-encoded, no 0x): morpho 0x9d53…1010, v3Factory 0x1f7d…2efa, blockSource 0x…64 (ArbSys), twapWindow 1800, minGap 3000, readGas 250000`,
    "",
  ].join("\n"),
);
console.log(`kit written to ${out}`);
