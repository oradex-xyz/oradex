import { test } from "node:test";
import assert from "node:assert/strict";
import { BRAND, DOMAIN_LIVE, TOKEN, hasGithub } from "../config/brand";

test("brand basics", () => {
  assert.equal(BRAND.name, "ORADEX");
  assert.equal(BRAND.symbol, "$ORDX");
  assert.equal(BRAND.url, "https://oradex.xyz");
});

test("nothing is claimed before it exists: no CA, no X handle, no repository link; the domain is marked live", () => {
  assert.equal(TOKEN.isLive, false);
  assert.equal(BRAND.hasX, false);
  assert.equal(hasGithub, false);
  assert.equal(DOMAIN_LIVE, true);
});
