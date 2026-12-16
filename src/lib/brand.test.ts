import { test } from "node:test";
import assert from "node:assert/strict";
import { BRAND, DOMAIN_LIVE, TOKEN, hasGithub } from "../config/brand";

test("brand basics", () => {
  assert.equal(BRAND.name, "ORADEX");
  assert.equal(BRAND.symbol, "$ORDX");
  assert.equal(BRAND.url, "https://oradex.xyz");
});

test("no CA before the token exists; the domain is marked live", () => {
  assert.equal(TOKEN.isLive, false);
  assert.equal(DOMAIN_LIVE, true);
});

test("X account and public repository point at the project's own accounts", () => {
  assert.equal(BRAND.hasX, true);
  assert.equal(BRAND.x, "https://x.com/oradex_xyz");
  assert.equal(BRAND.xHandle, "@oradex_xyz");
  assert.equal(hasGithub, true);
  assert.equal(BRAND.github, "https://github.com/oradex-xyz/oradex");
});
