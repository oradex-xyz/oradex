import "server-only";
import { CHAIN, serverRpc } from "@/config/brand";
import { readCappedResponse } from "@/lib/server/capped";

/*
 * JSON-RPC reads against Robinhood Chain from the server: the configured endpoint first, then the public fallbacks. Reads only;
 * nothing here signs or sends a transaction.
 *
 * Error messages: no text from an upstream error ever leaves this module. A revert (code 3 only) becomes the fixed message
 * "execution reverted" plus the revert data when it is well-formed hex; every other refusal becomes "RPC refused the request".
 */

const isLocal = (url: string) => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/.test(url);
// A local test chain (anvil) never falls back to mainnet endpoints: answers from two chains would mix.
const endpoints = () => (isLocal(serverRpc()) ? [serverRpc()] : [serverRpc(), CHAIN.fallbackRpc, CHAIN.spareRpc].filter((u, i, all) => all.indexOf(u) === i));
const timeoutFor = (url: string, live: number) => (isLocal(url) ? 45_000 : live);
let preferred = 0;

export class RpcError extends Error {
  constructor(
    message: string,
    /** a contract revert: message and data come from the contract */
    readonly revert = false,
    readonly data: string | null = null,
    readonly status = 0,
    /** do not try another endpoint */
    readonly final = revert,
  ) {
    super(message);
  }
}

export const REFUSED = "RPC refused the request";
export const REVERTED = "execution reverted";
const REVERT_DATA = /^0x([0-9a-fA-F]{2})*$/;
const BUSY_RETRIES = [500, 1500, 3500];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const MAX_RESPONSE_BYTES = 2_000_000;

export function isBusyBody(body: unknown): boolean {
  const e = (body as { error?: { code?: number; message?: string } } | null)?.error;
  return Boolean(e && (e.code === 429 || /too many requests/i.test(e.message ?? "")));
}

async function post(url: string, body: unknown, maxBytes = MAX_RESPONSE_BYTES) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutFor(url, 8_000));
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store", signal: ctrl.signal });
    if (!res.body) throw new RpcError(`RPC ${res.status}`, false, null, res.status);
    if (!res.ok) {
      await res.body.cancel().catch(() => undefined);
      throw new RpcError(`RPC ${res.status}`, false, null, res.status);
    }
    const text = await readCappedResponse(res, maxBytes);
    if (text === null) {
      ctrl.abort();
      throw new RpcError("Upstream response too large.", false, null, 0, true);
    }
    const parsed = JSON.parse(text);
    if (isBusyBody(parsed)) throw new RpcError("RPC 429", false, null, 429);
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

async function postPatient(url: string, body: unknown, maxBytes?: number) {
  for (let k = 0; ; k++) {
    try {
      return await post(url, body, maxBytes);
    } catch (e) {
      if (!(e instanceof RpcError && e.status === 429) || k >= BUSY_RETRIES.length) throw e;
      await sleep(BUSY_RETRIES[k] + Math.floor(Math.random() * 200));
    }
  }
}

/** Turns a JSON-RPC error object into an RpcError built from fixed strings only (plus validated revert data). */
export function fromNodeError(method: string, e: { message?: string; code?: number; data?: unknown }): RpcError {
  if (e.code === 3) {
    const data = typeof e.data === "string" && REVERT_DATA.test(e.data) && e.data.length <= 4096 ? e.data : null;
    return new RpcError(REVERTED, true, data);
  }
  // A refused transaction or estimate cannot change on another endpoint: final.
  const final = method === "eth_sendRawTransaction" || method === "eth_estimateGas";
  return new RpcError(REFUSED, false, null, 0, final);
}

export async function rpc<T>(method: string, params: unknown[], opts: { maxBytes?: number } = {}): Promise<T> {
  const list = endpoints();
  let last: unknown;
  let busy: RpcError | undefined;
  for (let n = 0; n < list.length; n++) {
    const i = (preferred + n) % list.length;
    try {
      const body = (await postPatient(list[i], { jsonrpc: "2.0", id: 1, method, params }, opts.maxBytes)) as { result?: T; error?: { message?: string; code?: number; data?: unknown } };
      if (body.error) throw fromNodeError(method, body.error);
      preferred = i;
      return body.result as T;
    } catch (error) {
      if (error instanceof RpcError && error.final) throw error;
      if (error instanceof RpcError && error.status === 429) busy ??= error;
      last = error;
    }
  }
  throw busy ?? last ?? new RpcError(REFUSED);
}

export async function rpcBatch<T>(calls: { method: string; params: unknown[] }[]): Promise<(T | null)[]> {
  if (calls.length === 0) return [];
  const list = endpoints();
  let last: unknown;
  for (let n = 0; n < list.length; n++) {
    const i = (preferred + n) % list.length;
    try {
      const body = (await postPatient(list[i], calls.map((c, id) => ({ jsonrpc: "2.0", id, ...c })))) as { id: number; result?: T; error?: unknown }[];
      if (!Array.isArray(body)) throw new RpcError("batch unsupported");
      preferred = i;
      const out: (T | null)[] = calls.map(() => null);
      for (const e of body) if (typeof e.id === "number" && e.id >= 0 && e.id < calls.length && !e.error && e.result !== undefined) out[e.id] = e.result;
      return out;
    } catch (error) {
      last = error;
    }
  }
  throw last ?? new RpcError(REFUSED);
}

/** An RpcFn for server reads. */
export const serverRpcFn = (method: string, params: unknown[]) => rpc<unknown>(method, params);
