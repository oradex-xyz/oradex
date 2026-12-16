import { test } from "node:test";
import assert from "node:assert/strict";
import { newMarketsNote } from "./format";

test("new-markets note agrees with its count", () => {
  assert.equal(newMarketsNote(1), "1 lending market created since the snapshot is not listed yet");
  assert.equal(newMarketsNote(2), "2 lending markets created since the snapshot are not listed yet");
  assert.equal(newMarketsNote(1200), "1,200 lending markets created since the snapshot are not listed yet");
});
