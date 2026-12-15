/*
 * What was run for this build, with the numbers the runs printed. Updated by hand after each full run (internal notes, "Tests");
 * nothing here is estimated. Gas: deployment cost from `forge test --gas-report`, record figures are execution gas measured
 * inside the fork tests (cold reads; the 21,000 base, calldata and Arbitrum's L1 data fee come on top). Robinhood Chain fork,
 * 15 Dec 2026, referensi/forge-fork-gas-report-1512.txt. Browser end-to-end rerun 16 Dec 2026: referensi/e2e-browser-1612.txt.
 */
export const CHECKED = {
  date: "15 and 16 Dec 2026",
  forge: { unit: 12, hostile: 12, fuzz: 3, invariant: 4, fork: 8 },
  fuzzRuns: 512,
  invariantRuns: "64 runs × 48 calls",
  npm: 48,
  e2e: 39,
  gas: {
    deploy: 1_621_145,
    recordTwap: 256_607,
    recordChainlinkFactory: 255_658,
    recordCustom: 288_790,
    recordOracleOnly: 147_207,
    recordMany3: 692_346,
  },
};
