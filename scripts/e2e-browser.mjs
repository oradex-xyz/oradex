// Browser end-to-end run against a local build (needs playwright and a local Chrome; pass PLAYWRIGHT_PATH or run from a folder
// that has playwright).
// 1. node scripts/rpc-relay.mjs 49735   (mainnet RPC on localhost for the fork)
//    anvil --fork-url http://127.0.0.1:49735 --port 7321 --prune-history --no-storage-caching
// 2. node scripts/e2e-setup.mjs http://127.0.0.1:7321 > e2e.json
// 3. build and start the site with NEXT_PUBLIC_ROBINHOOD_RPC_URL=http://127.0.0.1:7321, ROBINHOOD_RPC_URL=http://127.0.0.1:7321,
//    NEXT_PUBLIC_ORADEX_LOCAL_RECORDER and NEXT_PUBLIC_ORADEX_LOCAL_BLOCK from e2e.json (process environment, not an env file)
// 4. node scripts/e2e-browser.mjs e2e.json http://localhost:7322
// A fake EIP-6963 MetaMask (forwarding to anvil, which signs for the impersonated dev account) and a fake Phantom are injected.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const E = JSON.parse(readFileSync(process.argv[2] ?? "e2e.json", "utf8"));
const BASE = process.argv[3] ?? "http://localhost:7322";
const MARKET = process.env.E2E_MARKET ?? "0xbe3a53552a5600381ca1d858cc425a2601becbd77c43c753698890a22adbbb0d";
const ANVIL = E.anvil;
let failed = 0;
// Polls page text from Node. page.waitForFunction evaluates a string in the page, which this site's CSP (no 'unsafe-eval')
// refuses in current Playwright builds.
const waitText = async (page, sel, test, timeout) => {
  const end = Date.now() + timeout;
  for (;;) {
    const t = (await page.locator(sel).first().innerText({ timeout: 1000 }).catch(() => null)) ?? "";
    if (test(t)) return t;
    if (Date.now() > end) throw new Error(`timeout waiting for ${sel}`);
    await page.waitForTimeout(250);
  }
};
const ok = (name, cond, detail = "") => {
  if (!cond) failed++;
  console.log(cond ? "PASS" : "FAIL", name, detail);
};
const rpc = async (method, params = []) => (await fetch(ANVIL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((r) => r.json())).result;

const wallet = (acct) => `(() => {
  const ANVIL = ${JSON.stringify(ANVIL)}; const acct = ${JSON.stringify(acct)};
  let chain = "0x1"; const listeners = {};
  const emit = (ev, v) => (listeners[ev] || []).forEach((f) => f(v));
  const fwd = async (method, params) => { const r = await fetch(ANVIL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((x) => x.json()); if (r.error) throw Object.assign(new Error(r.error.message), { code: r.error.code, data: r.error.data }); return r.result; };
  const mm = { isMetaMask: true, on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); }, removeListener() {}, async request({ method, params }) {
    window.__log = window.__log || []; window.__log.push(method);
    if (method === "eth_requestAccounts" || method === "eth_accounts") return [acct];
    if (method === "eth_chainId") return chain;
    if (method === "wallet_switchEthereumChain") { if (params[0].chainId !== "0x1237" || !window.__added) throw Object.assign(new Error("Unrecognized chain"), { code: 4902 }); chain = "0x1237"; emit("chainChanged", chain); return null; }
    if (method === "wallet_addEthereumChain") { window.__added = params[0]; chain = params[0].chainId; emit("chainChanged", chain); return null; }
    if (method === "wallet_revokePermissions") return null;
    if (method === "wallet_getCapabilities") throw Object.assign(new Error("not supported"), { code: 4200 });
    if (method === "eth_sendTransaction") { window.__sent = (window.__sent || 0) + 1; return fwd(method, [{ ...params[0], from: acct }]); }
    return fwd(method, params || []);
  } };
  const ph = { isPhantom: true, on() {}, removeListener() {}, async request() { throw new Error("no"); } };
  const icon = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>";
  const announce = () => {
    window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info: { uuid: "1", name: "MetaMask", icon, rdns: "io.metamask" }, provider: mm }) }));
    window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info: { uuid: "2", name: "Phantom", icon, rdns: "app.phantom" }, provider: ph }) }));
  };
  window.addEventListener("eip6963:requestProvider", announce); announce();
})();`;

const overflow = (page) =>
  page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const bad = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).position === "fixed") continue;
      if (r.right <= W + 1 && r.left >= -1) continue;
      let p = el.parentElement;
      let clipped = false;
      while (p && p !== document.body) {
        const o = getComputedStyle(p).overflowX;
        if (o !== "visible") {
          clipped = true;
          break;
        }
        p = p.parentElement;
      }
      if (!clipped) bad.push(`${el.tagName}.${String(el.className).slice(0, 30)}`);
    }
    return bad.slice(0, 4);
  });

const snapshot = await rpc("evm_snapshot");
await rpc("anvil_setBalance", [E.wallet, "0x8ac7230489e80000"]); // 10 ETH for gas
await rpc("anvil_impersonateAccount", [E.wallet]);
// The owner's deploy page was removed after the recorder went live and was verified (16 Dec 2026): 404 even on localhost.
ok("/deploy is gone (404 on localhost)", (await fetch(BASE + "/deploy")).status === 404);

const browser = await chromium.launch({ channel: "chrome" });
async function actor(width = 1280, withWallet = true) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  // A cold fork answers slowly (every storage slot is fetched from mainnet), and streamed pages finish loading only when
  // their last chain read does.
  ctx.setDefaultTimeout(Number(process.env.E2E_TIMEOUT ?? 240_000));
  ctx.setDefaultNavigationTimeout(Number(process.env.E2E_TIMEOUT ?? 240_000));
  if (withWallet) await ctx.addInitScript(wallet(E.wallet));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  return { ctx, page };
}

try {
  // 1. Wallet dialog: one dialog, MetaMask ready, Phantom disabled, WalletConnect state, footer with the chain.
  {
    const { ctx, page } = await actor(1280);
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.click("[data-testid=nav-connect]", { timeout: 120000 });
    const dlg = page.locator("[data-testid=wallet-dialog]");
    await dlg.waitFor();
    ok("wallet dialog opens, portalled to body", await page.evaluate(() => document.querySelector("[data-testid=wallet-dialog]")?.closest("header") === null));
    ok("MetaMask listed and enabled", await page.locator("[data-testid='wallet-io.metamask']").isEnabled());
    ok("Phantom listed but disabled", await page.locator("[data-testid='wallet-app.phantom']").isDisabled());
    ok("WalletConnect row present", (await page.locator("[data-testid=wallet-walletconnect]").count()) === 1);
    ok("footer names the chain and id", /Robinhood Chain · chain id 4663/.test(await dlg.innerText()));
    await page.click("[data-testid='wallet-io.metamask']");
    await page.waitForSelector("[data-testid=account-chip]");
    ok("connect adds the chain when the wallet does not know it", await page.evaluate(() => Boolean(window.__added) && window.__added.chainId === "0x1237"));
    await page.click("[data-testid=account-chip]");
    await page.waitForSelector("[data-testid=account-menu]");
    ok("account menu shows the network", /Robinhood Chain/.test(await page.locator("[data-testid=account-network]").innerText()));
    await waitText(page, "[data-testid=account-balance]", (t) => t !== "" && !/…/.test(t), 15000).catch(() => {});
    ok("account menu shows the native balance", /ETH/.test(await page.locator("[data-testid=account-balance]").innerText()));
    for (const w of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(150);
      const bad = await overflow(page);
      ok(`no horizontal overflow at ${w} after connect`, bad.length === 0, bad.join(" | "));
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    if (!(await page.locator("[data-testid=account-menu]").count())) await page.click("[data-testid=account-chip]");
    await page.click("[data-testid=account-disconnect]");
    await page.waitForSelector("[data-testid=nav-connect]");
    ok("disconnect returns to the Connect button", true);
    await ctx.close();
  }

  // 2. Overflow before connect on every route.
  {
    const { ctx, page } = await actor(1280, false);
    for (const r of ["/", "/board", `/market/${MARKET}`, "/method", "/evidence", "/roadmap", "/token"]) {
      await page.goto(BASE + r, { waitUntil: "domcontentloaded" });
      for (const w of [360, 1440]) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.waitForTimeout(1200); // entrance transitions (translateX) finish first
        const bad = await overflow(page);
        ok(`no horizontal overflow on ${r.replace(MARKET, "<market>")} at ${w}`, bad.length === 0, bad.join(" | "));
      }
    }
    await ctx.close();
  }

  // 3. "Read a TWAP market now": the browser reads oracle, pool and feed and runs the recorder's read(); nothing is sent.
  const { ctx, page } = await actor(1280);
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.click("[data-testid=read-now-bar]");
  await page.waitForSelector("[data-testid=read-now-result]", { timeout: 90000 });
  const rn = await page.locator("[data-testid=read-now-result]").innerText();
  ok("one-click read shows oracle, pool and feed prices", (rn.match(/\$\d/g) ?? []).length >= 3, rn.replace(/\s+/g, " ").slice(0, 160));
  const rr = await page.locator("[data-testid=read-now-recorder]").innerText();
  ok("the recorder's own read() answers with all three flags and agrees with the direct read", /flags 7 of 7/.test(rr) && /matches the direct read/.test(rr), rr.slice(0, 200));
  ok("no transaction sent by the one-click read", (await page.evaluate(() => window.__sent ?? 0)) === 0);

  // 4. Market page: the preview runs read() on the local recorder.
  await page.goto(BASE + `/market/${MARKET}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-testid=market-live]", { timeout: 120000 });
  ok("market page shows a status and three prices", /\$\d/.test(await page.locator("[data-testid=m-oracle]").innerText()));
  await page.click("[data-testid=preview-btn]");
  await page.waitForSelector("[data-testid=preview-result]", { timeout: 60000 });
  ok("preview returns flags 7 of 7", /7 of 7/.test(await page.locator("[data-testid=preview-result]").innerText()));

  // 5. Record from the visitor's wallet.
  await page.click("[data-testid=record-btn]"); // opens the dialog
  await page.click("[data-testid='wallet-io.metamask']");
  await page.waitForSelector("[data-testid=account-chip]");
  await page.click("[data-testid=record-btn]");
  await waitText(page, "[data-testid=record-status]", (t) => /Recorded in block|failed|refused|declined|not/i.test(t), 90000);
  const s1 = await page.locator("[data-testid=record-status]").innerText();
  ok("first reading recorded", /Recorded in block/.test(s1), s1);

  // 6. A second reading of the same market, pool and feed right away is refused in plain words; the wallet is never asked.
  const sentBefore = await page.evaluate(() => window.__sent ?? 0);
  await rpc("anvil_mine", ["0x3"]);
  await page.click("[data-testid=record-btn]");
  await waitText(page, "[data-testid=record-status]", (t) => t !== s1, 60000).catch(() => {});
  const s2 = await page.locator("[data-testid=record-status]").innerText();
  ok("a reading inside the 50-minute gap is refused with the next time", /next reading is accepted at/.test(s2), s2);
  ok("the refused reading never reached the wallet", (await page.evaluate(() => window.__sent ?? 0)) === sentBefore);
  const logs = await rpc("eth_getLogs", [{ address: E.recorder, fromBlock: "0x" + E.deployBlock.toString(16), toBlock: "latest" }]);
  ok("recorder emitted exactly one Reading event", logs.length === 1, `${logs.length} logs`);

  // 7. After the market cache expires (45 s), the page lists the reading.
  await page.waitForTimeout(47_000);
  await page.goto(BASE + `/market/${MARKET}`, { waitUntil: "networkidle" });
  await page.waitForSelector("[data-testid=readings] table", { timeout: 90000 }).catch(() => {});
  ok("market page lists the recorded reading", (await page.locator("[data-testid=readings] tbody tr").count()) === 1);
  await ctx.close();
} finally {
  await browser.close();
  await rpc("evm_revert", [snapshot]);
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
