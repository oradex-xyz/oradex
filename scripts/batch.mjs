// JSON-RPC batches against the official RPC (through rhrpc.mjs), with backoff when the node answers 429.
import { rpcRaw } from "./rhrpc.mjs";

export async function batch(calls, size = 25) {
  const out = [];
  for (let i = 0; i < calls.length; i += size) {
    const body = JSON.stringify(calls.slice(i, i + size).map((c, k) => ({ jsonrpc: "2.0", id: i + k, method: c[0], params: c[1] })));
    let res = null;
    for (let a = 0; a < 12; a++) {
      try {
        res = JSON.parse(await rpcRaw(body));
      } catch {
        res = null;
      }
      if (Array.isArray(res) && !res.some((r) => r.error && r.error.code === 429)) break;
      res = null;
      await new Promise((r) => setTimeout(r, 2000 * (a + 1)));
    }
    if (!Array.isArray(res)) throw new Error("batch failed after retries");
    res.sort((a, b) => a.id - b.id);
    for (const r of res) out.push(r.error ? null : r.result);
    await new Promise((r) => setTimeout(r, 250));
  }
  return out;
}
