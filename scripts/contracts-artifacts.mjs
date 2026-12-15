#!/usr/bin/env node
// Copies the OradexRecorder ABI and creation bytecode from the forge build (contracts/out) into src/lib/contracts/ for the site,
// the local deploy tool, the anvil deploy script and verify-deployment, and prints the sha256 of the creation code. It also
// writes the runtime code the constructor produces with the mainnet parameters, read with a contract-creation eth_call against
// Robinhood Chain: while the recorder is not deployed, the preview places this code at a virtual address and runs read() on it.
// Run after `forge build` in contracts/.
//   node scripts/contracts-artifacts.mjs            write everything (needs the chain for the runtime code)
//   node scripts/contracts-artifacts.mjs --check    write nothing; exit 1 if the committed ABI/creation code differ from the build
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { encodeAbiParameters, keccak256 } from "viem";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const j = JSON.parse(readFileSync(join(root, "contracts", "out", "OradexRecorder.sol", "OradexRecorder.json"), "utf8"));
const bytecode = j.bytecode.object;
const dir = join(root, "src", "lib", "contracts");
const cfg = readFileSync(join(root, "src", "config", "contracts.ts"), "utf8");
const pick = (name) => /"?(0x[0-9a-f]{40}|\d+)"?/.exec(cfg.slice(cfg.indexOf(`  ${name}: `) + name.length + 4))[1];
const P = { morpho: pick("morpho"), v3Factory: pick("v3Factory"), blockSource: pick("blockSource"), twapWindow: Number(pick("twapWindow")), minGap: Number(pick("minGap")), readGas: Number(pick("readGas")) };
const args = encodeAbiParameters(
  [{ type: "address" }, { type: "address" }, { type: "address" }, { type: "uint32" }, { type: "uint32" }, { type: "uint32" }],
  [P.morpho, P.v3Factory, P.blockSource, P.twapWindow, P.minGap, P.readGas],
);
const files = { "recorder-abi.json": JSON.stringify(j.abi) + "\n", "bytecode.json": JSON.stringify({ OradexRecorder: bytecode }) + "\n" };
const sha = createHash("sha256").update(Buffer.from(bytecode.slice(2), "hex")).digest("hex");

if (process.argv.includes("--check")) {
  const stale = Object.entries(files).filter(([f, body]) => {
    try {
      return readFileSync(join(dir, f), "utf8") !== body;
    } catch {
      return true;
    }
  });
  for (const [f] of stale) console.log(`FAIL src/lib/contracts/${f} differs from contracts/out (run npm run contracts:artifacts)`);
  let runtimeOk = true;
  try {
    const rt = JSON.parse(readFileSync(join(dir, "runtime.json"), "utf8"));
    if (rt.creationSha256 !== sha) {
      runtimeOk = false;
      console.log("FAIL src/lib/contracts/runtime.json was made from another build");
    }
  } catch {
    runtimeOk = false;
    console.log("FAIL src/lib/contracts/runtime.json missing");
  }
  if (stale.length || !runtimeOk) process.exit(1);
  console.log("PASS src/lib/contracts matches the forge build");
} else {
  mkdirSync(dir, { recursive: true });
  for (const [f, body] of Object.entries(files)) writeFileSync(join(dir, f), body);
  const { rpc } = await import("./rhrpc.mjs");
  const runtime = await rpc("eth_call", [{ data: bytecode + args.slice(2), gas: "0x1c9c380" }, "latest"]);
  if (!/^0x[0-9a-f]{200,}$/.test(runtime)) throw new Error("creation eth_call returned no code: " + String(runtime).slice(0, 120));
  writeFileSync(join(dir, "runtime.json"), JSON.stringify({ creationSha256: sha, ...P, args, runtimeKeccak: keccak256(runtime), runtime }) + "\n");
  console.log(`runtime code ${runtime.length / 2 - 1} bytes, keccak ${keccak256(runtime)}`);
}
console.log(`OradexRecorder creation code ${bytecode.length / 2 - 1} bytes, sha256 ${sha}`);
