import { test } from "node:test";
import assert from "node:assert/strict";
import { BRAND, DOMAIN_LIVE, TOKEN, buyUrl, chartUrl, hasGithub } from "../config/brand";
import { readTargets } from "./relay";

test("brand basics", () => {
  assert.equal(BRAND.name, "ORADEX");
  assert.equal(BRAND.symbol, "$ORDX");
  assert.equal(BRAND.url, "https://oradex.xyz");
});

test("the $ORDX address is live and every token link derives from it; the domain is marked live", () => {
  const ca = "0xed8c75d2b683bf92c9a9ec4b77b4a2fa4be11ccd";
  assert.equal(BRAND.ca, ca);
  assert.equal(BRAND.ticker, "ORDX"); // on-chain symbol of the token
  assert.equal(TOKEN.isLive, true);
  assert.equal(TOKEN.explorerUrl, `https://robinhoodchain.blockscout.com/token/${ca}`);
  assert.equal(buyUrl(), `https://ponsfamily.com/launchpad/${ca}`);
  assert.equal(chartUrl(BRAND.ca), `https://www.dextools.io/app/en/robinhood/pair-explorer/${ca}`);
  assert.ok(readTargets().has(ca));
  assert.equal(DOMAIN_LIVE, true);
});

test("X account and public repository point at the project's own accounts", () => {
  assert.equal(BRAND.hasX, true);
  assert.equal(BRAND.x, "https://x.com/oradex_xyz");
  assert.equal(BRAND.xHandle, "@oradex_xyz");
  assert.equal(hasGithub, true);
  assert.equal(BRAND.github, "https://github.com/oradex-xyz/oradex");
});
