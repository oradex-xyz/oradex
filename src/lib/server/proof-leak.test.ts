import { test } from "node:test";
import assert from "node:assert/strict";

// A store whose every call throws an error carrying a credential, and an RPC URL with a secret path that refuses connections.
const SECRET = "redis://user:secret@host:6379";
const thrower = () => {
  throw new Error(`connect ECONNREFUSED ${SECRET}`);
};
// The rate limiter's counter works (so the route answers); every other read and write throws.
const failing = new Proxy({}, { get: (_t, k) => (k === "incrByEx" ? async () => 1 : async () => thrower()) });
(globalThis as Record<string, unknown>).__oradexStore = { connecting: null, cached: failing };
process.env.ROBINHOOD_RPC_URL = "http://127.0.0.1:9/key-SECRETRPC";
process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL = "http://127.0.0.1:9/key-SECRETRPC";

test("store and RPC error text never reaches /api/proof, /api/board or /api/market", async () => {
  const logged = console.error;
  console.error = () => {};
  try {
    const { GET } = await import("../../app/api/proof/route");
    const res = await GET(new Request("http://localhost/api/proof"));
    const text = await res.text();
    assert.equal(res.status, 200, text.slice(0, 200));
    for (const leak of ["secret", "redis://", "user:", "ECONNREFUSED", "SECRETRPC", "127.0.0.1:9"]) assert.equal(text.includes(leak), false, `"${leak}" leaked`);
    const board = await import("../../app/api/board/route");
    const r2 = await board.GET(new Request("http://localhost/api/board"));
    const t2 = await r2.text();
    for (const leak of ["secret", "redis://", "ECONNREFUSED", "SECRETRPC", "127.0.0.1:9"]) assert.equal(t2.includes(leak), false, `"${leak}" leaked from /api/board`);
    const market = await import("../../app/api/market/[id]/route");
    const id = "0xbe3a53552a5600381ca1d858cc425a2601becbd77c43c753698890a22adbbb0d";
    const r3 = await market.GET(new Request(`http://localhost/api/market/${id}`), { params: Promise.resolve({ id }) });
    const t3 = await r3.text();
    for (const leak of ["secret", "redis://", "ECONNREFUSED", "SECRETRPC", "127.0.0.1:9"]) assert.equal(t3.includes(leak), false, `"${leak}" leaked from /api/market`);
  } finally {
    console.error = logged;
  }
});

test("public errors are fixed words", async () => {
  const { classify, publicError } = await import("./public-error");
  const logged = console.error;
  console.error = () => {};
  try {
    assert.equal(publicError("history", new Error(`boom ${SECRET}`)), "history: failed");
    assert.equal(classify(new Error("RPC 429: Too Many Requests")), "rpc busy");
    assert.equal(classify(new Error("query returned more than 10000 results")), "answer too large");
  } finally {
    console.error = logged;
  }
});
