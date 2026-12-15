import { test } from "node:test";
import assert from "node:assert/strict";
import { fromNodeError, REFUSED, REVERTED } from "./rpc";

const shown = (e: { message: string; data: string | null }) => JSON.stringify({ message: e.message, data: e.data });

test("a code 3 revert carrying an upstream URL shows only the fixed text", () => {
  const e = fromNodeError("eth_call", { code: 3, message: "execution reverted: https://x.alchemy.com/v2/SECRETKEY123456789012345", data: "0x08c379a0" });
  assert.equal(e.revert, true);
  assert.equal(e.message, REVERTED);
  assert.equal(e.data, "0x08c379a0");
  assert.ok(!shown(e).includes("alchemy") && !shown(e).includes("SECRET"));
});

test("any other upstream error gives the generic text only, final for sends and estimates", () => {
  const leak = { code: -32000, message: "execution reverted https://x.alchemy.com/v2/SECRETKEY123456789012345", data: "0xdead" };
  for (const m of ["eth_call", "eth_estimateGas", "eth_sendRawTransaction"]) {
    const e = fromNodeError(m, leak);
    assert.equal(e.revert, false);
    assert.equal(e.message, REFUSED);
    assert.equal(e.data, null);
    assert.equal(e.final, m !== "eth_call");
    assert.ok(!shown(e).includes("alchemy") && !shown(e).includes("SECRET"));
  }
});

test("revert data that is not even-length hex, or too long, is dropped", () => {
  for (const data of ["https://x.alchemy.com/v2/SECRET", "0xabc", "0x" + "ab".repeat(2048), 42]) {
    assert.equal(fromNodeError("eth_call", { code: 3, message: "x", data }).data, null);
  }
});
