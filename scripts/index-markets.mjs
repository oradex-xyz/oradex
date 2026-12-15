#!/usr/bin/env node
// Builds data/markets.json: every Morpho Blue market on Robinhood Chain that takes an official stock token as collateral and
// has supply, with its oracle classified from the chain, the reference Chainlink feed of its stock and the deepest canonical
// Uniswap v3 pool of the same pair. Everything is read from the chain; the Chainlink feed list comes from Chainlink's own
// directory file and every entry used is checked on chain (description(), decimals()).
//   node scripts/index-markets.mjs
// Oracle classes (rules in /method):
//   chainlink  the oracle names its feed (BASE_FEED_1() or feed()) and that feed is in Chainlink's published list
//   twap       the oracle names a pool (pool() or POOL()) that the Uniswap v3 factory recognises, and a window
//   unknown    anything else. Official feed addresses that appear inside its code are listed as a hint, not as a class.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { keccak256, toFunctionSelector as sel } from "viem";
import { rpc } from "./rhrpc.mjs";
import { batch } from "./batch.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MORPHO = "0x9d53d5e3bd5e8d4cbfa6db1ca238aea02e651010";
const TOPIC = "0xac4b2400f169220b0c0afdde7a0b32e775ba727ea1cb30b35f935cdaab8683ac";
const ORACLE_FACTORY = "0xb7c16f6f8cf531447bf27ca7220f981e79c9cdf2";
const V3_FACTORY = "0x1f7d7550b1b028f7571e69a784071f0205fd2efa";
const STOCK_FACTORY = "0x4783c67b63de2b358ac5951a7d41f47a38f3c046";
const STOCK_CODEHASH = "0x6c1fdd40002dcb440c7fff6a84171404d279ccb057803b65826f7546acd65630";
const LOAN = { "0x5fc5360d0400a0fd4f2af552add042d716f1d168": { symbol: "USDG", decimals: 6 }, "0x0bd7d308f8e1639fab988df18a8011f41eacad73": { symbol: "WETH", decimals: 18 } };
const DIRECTORY = "https://reference-data-directory.vercel.app/feeds-robinhood-mainnet.json";
const w = (a) => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");
const call = (to, data) => ["eth_call", [{ to, data }, "latest"]];
const word = (h) => (h && h.length >= 66 ? BigInt(h.slice(0, 66)) : null);
const addr = (h) => { const v = word(h); return v !== null && v >> 160n === 0n && v !== 0n ? "0x" + v.toString(16).padStart(40, "0") : null; };
const str = (h) => { try { if (!h || h.length < 130) return null; const len = parseInt(h.slice(66, 130), 16); return Buffer.from(h.slice(130, 130 + len * 2), "hex").toString(); } catch { return null; } };

// 1. Every CreateMarket log (the node allows 10M blocks per request).
const head = parseInt(await rpc("eth_blockNumber"), 16);
const all = [];
for (let from = 0; from <= head; from += 10_000_000) {
  const to = Math.min(head, from + 9_999_999);
  const logs = await rpc("eth_getLogs", [{ address: MORPHO, topics: [TOPIC], fromBlock: "0x" + from.toString(16), toBlock: "0x" + to.toString(16) }]);
  for (const l of logs) {
    const d = l.data.slice(2);
    const x = (i) => d.slice(i * 64, i * 64 + 64);
    all.push({ id: l.topics[1], loan: "0x" + x(0).slice(24), collateral: "0x" + x(1).slice(24), oracle: "0x" + x(2).slice(24), irm: "0x" + x(3).slice(24), lltv: BigInt("0x" + x(4)).toString(), createdBlock: parseInt(l.blockNumber, 16) });
  }
}
console.log("markets", all.length, "at block", head);

// 2. Supply per market; active = supply > 0.
const st = await batch(all.map((m) => call(MORPHO, "0x5c60e39a" + m.id.slice(2))));
all.forEach((m, i) => (m.supply = st[i] ? BigInt(st[i].slice(0, 66)) : 0n));
const active = all.filter((m) => m.supply > 0n);
const activeOracles = [...new Set(active.map((m) => m.oracle))];
const aoCode = await batch(activeOracles.map((o) => ["eth_getCode", [o, "latest"]]));
const observeOracles = aoCode.filter((c) => c && c.includes("883bdbfd")).length;
console.log("active", active.length, "active oracles", activeOracles.length, "with observe selector", observeOracles);

// 3. Official stock collateral: code hash + factory.tokenAddress(uid()) == token.
const cols = [...new Set(active.map((m) => m.collateral))];
const [codes, uids, syms, decs] = await Promise.all([
  batch(cols.map((c) => ["eth_getCode", [c, "latest"]])),
  batch(cols.map((c) => call(c, sel("uid()")))),
  batch(cols.map((c) => call(c, sel("symbol()")))),
  batch(cols.map((c) => call(c, sel("decimals()")))),
]);
const back = await batch(cols.map((c, i) => call(STOCK_FACTORY, sel("tokenAddress(bytes32)") + (uids[i] ?? "0x").slice(2).padEnd(64, "0").slice(0, 64))));
const stock = {};
cols.forEach((c, i) => { if (codes[i] && keccak256(codes[i]) === STOCK_CODEHASH && addr(back[i]) === c) stock[c] = { symbol: str(syms[i]), decimals: Number(word(decs[i])) }; });
const markets = active.filter((m) => stock[m.collateral] && LOAN[m.loan]);
console.log("stock-collateral markets", markets.length, "stocks", new Set(markets.map((m) => m.collateral)).size);

// 4. Chainlink directory: standard (24/5) and 24/7 feeds per base asset, confirmed on chain.
const dir = await (await fetch(DIRECTORY)).json();
const baseOf = (f) => {
  const m = /^Robinhood ([A-Z.]+)(?: \/ USD|-USD| \(24\/7\))/.exec(f.name);
  if (m) return m[1];
  const b = f.docs?.baseAsset;
  return b ? b.replace(/^RH/, "") : null;
};
const feedBy = {};
const official = new Map();
for (const f of dir) {
  const base = baseOf(f);
  for (const [p, kind] of [[f.proxyAddress, "standard"], [f.secondaryProxyAddress, "svr"]]) if (p) official.set(p.toLowerCase(), { name: f.name, kind, base });
  if (!base) continue;
  const is247 = f.feedType === "247Price" || /\(24\/7\)/.test(f.name);
  const entry = { address: f.proxyAddress.toLowerCase(), name: f.name, heartbeat: f.heartbeat, deviation: f.threshold, hours: is247 ? "24/7" : f.docs?.marketHours === "us_equities_24/5" ? "24/5" : "24/7" };
  feedBy[base] ??= {};
  feedBy[base][is247 ? "f247" : "std"] = entry;
}
const usedFeeds = [...new Set(markets.flatMap((m) => [feedBy[stock[m.collateral].symbol]?.std?.address, feedBy[stock[m.collateral].symbol]?.f247?.address]).filter(Boolean))];
const fd = await batch(usedFeeds.flatMap((f) => [call(f, sel("description()")), call(f, sel("decimals()"))]));
const feedCheck = {};
usedFeeds.forEach((f, i) => (feedCheck[f] = { description: str(fd[2 * i]), decimals: Number(word(fd[2 * i + 1])) }));

// 5. Oracles: factory flag, feed/pool getters, code size, official feeds inside the code.
const oracles = [...new Set(markets.map((m) => m.oracle))];
const G = ["BASE_FEED_1()", "BASE_FEED_2()", "QUOTE_FEED_1()", "QUOTE_FEED_2()", "feed()", "pool()", "POOL()", "window()", "TWAP_WINDOW()", "twapWindow()"];
const og = await batch(oracles.flatMap((o) => [...G.map((g) => call(o, sel(g))), ["eth_getCode", [o, "latest"]], call(ORACLE_FACTORY, sel("isMorphoChainlinkOracleV2(address)") + w(o))]));
const O = {};
oracles.forEach((o, i) => {
  const r = og.slice(i * (G.length + 2), (i + 1) * (G.length + 2));
  const g = Object.fromEntries(G.map((n, k) => [n, r[k]]));
  const code = (r[G.length] ?? "0x").toLowerCase();
  const fromFactory = word(r[G.length + 1]) === 1n;
  const named = addr(g["BASE_FEED_1()"]) ?? addr(g["feed()"]);
  const pool = addr(g["pool()"]) ?? addr(g["POOL()"]);
  const win = word(g["window()"]) ?? word(g["TWAP_WINDOW()"]) ?? word(g["twapWindow()"]);
  const inCode = [...official.keys()].filter((a) => code.includes(a.slice(2))).map((a) => `${official.get(a).name} (${official.get(a).kind})`);
  O[o] = { fromFactory, namedFeed: named, pool, window: win === null ? null : Number(win), codeSize: (code.length - 2) / 2, inCode, quoteFeed: addr(g["QUOTE_FEED_1()"]), baseFeed2: addr(g["BASE_FEED_2()"]) };
});
// confirm TWAP pools with the factory
const tw = Object.entries(O).filter(([, v]) => v.pool);
const tp = await batch(tw.flatMap(([, v]) => [call(v.pool, sel("token0()")), call(v.pool, sel("token1()")), call(v.pool, sel("fee()"))]));
const tf = await batch(tw.map((_, i) => call(V3_FACTORY, sel("getPool(address,address,uint24)") + w(addr(tp[3 * i])) + w(addr(tp[3 * i + 1])) + word(tp[3 * i + 2]).toString(16).padStart(64, "0"))));
tw.forEach(([o, v], i) => (O[o].poolCanonical = addr(tf[i]) === v.pool));

// 6. Deepest canonical v3 pool of (collateral, loan) by in-range liquidity.
const pairs = [...new Set(markets.map((m) => m.collateral + ":" + m.loan))];
const FEES = [100, 500, 3000, 10000];
const gp = await batch(pairs.flatMap((p) => { const [a, b] = p.split(":"); return FEES.map((f) => call(V3_FACTORY, sel("getPool(address,address,uint24)") + w(a) + w(b) + f.toString(16).padStart(64, "0"))); }));
const cand = [];
pairs.forEach((p, i) => FEES.forEach((f, k) => { const a = addr(gp[i * FEES.length + k]); if (a) cand.push({ pair: p, fee: f, address: a }); }));
const lq = await batch(cand.map((c) => call(c.address, sel("liquidity()"))));
cand.forEach((c, i) => (c.liquidity = word(lq[i]) ?? 0n));
const best = {};
for (const c of cand) if (c.liquidity > 0n && (!best[c.pair] || c.liquidity > best[c.pair].liquidity)) best[c.pair] = c;

// 7. Assemble.
const out = markets.map((m) => {
  const o = O[m.oracle];
  const sym = stock[m.collateral].symbol;
  const ref = feedBy[sym] ?? {};
  let kind = "unknown";
  const oracleFeed = o.namedFeed ? { address: o.namedFeed, name: official.get(o.namedFeed)?.name ?? null } : null;
  if (o.namedFeed && official.has(o.namedFeed)) kind = "chainlink";
  else if (o.pool && o.poolCanonical && o.window) kind = "twap";
  const p = kind === "twap" ? { address: o.pool, fee: null, oracles: true } : best[m.collateral + ":" + m.loan] ? { address: best[m.collateral + ":" + m.loan].address, fee: best[m.collateral + ":" + m.loan].fee, oracles: false } : null;
  if (p && p.fee === null) p.fee = cand.find((c) => c.address === p.address)?.fee ?? null;
  return {
    id: m.id,
    symbol: sym,
    collateral: m.collateral,
    collateralDecimals: stock[m.collateral].decimals,
    loan: m.loan,
    loanSymbol: LOAN[m.loan].symbol,
    loanDecimals: LOAN[m.loan].decimals,
    oracle: m.oracle,
    lltv: m.lltv,
    createdBlock: m.createdBlock,
    kind,
    fromFactory: o.fromFactory,
    oracleFeed,
    twap: kind === "twap" ? { pool: o.pool, window: o.window } : null,
    oracleCodeSize: o.codeSize,
    feedsInCode: kind === "unknown" ? o.inCode : [],
    pool: p,
    feed: ref.std ? { ...ref.std, ...feedCheck[ref.std.address] } : null,
    feed247: ref.f247 ? { ...ref.f247, ...feedCheck[ref.f247.address] } : null,
  };
});
out.sort((a, b) => a.symbol.localeCompare(b.symbol) || a.id.localeCompare(b.id));
const summary = {
  block: head,
  generatedAt: new Date().toISOString(),
  morphoMarkets: all.length,
  activeMarkets: active.length,
  activeOraclesWithObserve: observeOracles,
  stockMarkets: out.length,
  stocks: new Set(out.map((m) => m.symbol)).size,
  kinds: out.reduce((a, m) => ((a[m.kind] = (a[m.kind] ?? 0) + 1), a), {}),
  directoryFeeds: dir.length,
};
mkdirSync(join(root, "data"), { recursive: true });
writeFileSync(join(root, "data", "markets.json"), JSON.stringify({ summary, markets: out }, null, 1) + "\n");
console.log(JSON.stringify(summary));
