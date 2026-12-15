import { isAddress } from "@/config/brand";

/*
 * OradexRecorder on Robinhood Chain, deployed 16 Dec 2026 (block 138874471). The address, the deploy block and the deploy
 * transaction live here (one place) and every page, /api/proof and llms.txt read them. Without an address, pages say "not
 * deployed yet" and the record button stays disabled; the recorder preview always runs the exact compiled recorder code
 * against live chain state with a read-only eth_call (state override), which sends nothing.
 *
 * Constructor parameters, fixed at deploy (reasons in the internal notes, "Parameters"):
 *   morpho       Morpho Blue singleton; the oracle of a market always comes from Morpho, never from the caller.
 *   v3Factory    Uniswap v3 factory; a pool is accepted only when this factory names it for its own tokens and fee.
 *   blockSource  ArbSys precompile; arbBlockNumber() is the L2 block number stored with each reading.
 *   twapWindow   1800 s, the window of the one TWAP oracle that backs a stock-token market on 15 Dec 2026.
 *   minGap       3000 s between two readings of the same (market, pool, feed), so an hourly keeper always fits.
 *   readGas      250,000 gas forwarded to each outside read (the heaviest oracle read measured on a fork used < 60,000).
 */
export const DEPLOYED = {
  // deployed 16 Dec 2026
  recorder: "0x93c94a101911f4592c3e9d8ab0d1cb305a149a70" as string,
  deployBlock: 138874471,
  deployTx: "0x17e635315e96af2327a17c09d656e2ce4aa4f849ee536c58d1d68dd756bf06b6" as string,
  /** gasUsed from the deploy transaction's receipt (status 1), as printed by verify-deployment on 16 Dec 2026. */
  deployGas: 1_632_454,
  /** Source verified on the Robinhood Chain Blockscout explorer, 16 Dec 2026. */
  verified: true,
};

export const PARAMS = {
  morpho: "0x9d53d5e3bd5e8d4cbfa6db1ca238aea02e651010",
  v3Factory: "0x1f7d7550b1b028f7571e69a784071f0205fd2efa",
  blockSource: "0x0000000000000000000000000000000000000064",
  twapWindow: 1800,
  minGap: 3000,
  readGas: 250000,
} as const;

/** Address the read-only preview places the compiled recorder at (eth_call state override) while nothing is deployed. */
export const VIRTUAL_RECORDER = "0x000000000000000000000000000000000000d0d0" as const;

/** Local end-to-end runs (anvil, RPC on 127.0.0.1) may point the site at their own deployment. Ignored on any other RPC. */
const LOCAL_RPC = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(process.env.NEXT_PUBLIC_ROBINHOOD_RPC_URL ?? "");
const localRecorder = LOCAL_RPC ? (process.env.NEXT_PUBLIC_ORADEX_LOCAL_RECORDER ?? "") : "";

export const CONTRACTS = {
  recorder: (isAddress(localRecorder) ? localRecorder : DEPLOYED.recorder).toLowerCase() as `0x${string}` | "",
  deployBlock: isAddress(localRecorder) ? Number(process.env.NEXT_PUBLIC_ORADEX_LOCAL_BLOCK ?? 0) : DEPLOYED.deployBlock,
};

export const recorderLive = () => isAddress(CONTRACTS.recorder);

/** One sentence about the on-chain readings for meta descriptions and llms.txt; it follows the deploy state. */
export function recorderSentence(): string {
  return recorderLive()
    ? "Anyone can record a reading of a market on the OradexRecorder contract: the oracle's price, a pool's 30-minute average and a reference feed, read in one transaction."
    : "The OradexRecorder contract is written and tested but not deployed yet, so no reading is on chain; every number on this site is read from the chain live.";
}

/** What each role can do, stated exactly as the contract enforces it. Used on /method, /evidence, /api/proof and llms.txt. */
export const POWERS: string[] = [
  "Anyone can call record(marketId, pool, feed). The oracle is read from the lending contract's own market parameters, never taken from the caller. The pool must be the Uniswap v3 factory's own pool for its tokens and must hold the market's collateral token; a feed must be a contract. Anything else reverts.",
  "There is no owner, no admin key, no fee, no pause and no upgrade. The lending contract, the pool factory, the block source, the 30-minute window, the 50-minute gap and the gas per read are fixed in the constructor; nothing can change them.",
  "The same (market, pool, feed) set can be recorded once per 50 minutes. The gap is kept per set, so a reading against an odd pool or feed never holds back a reading against the real ones.",
  "Each outside read gets a fixed gas allowance and at most a fixed answer size. A call that cannot give a read its full allowance reverts (NotEnoughGas), so a failed read in a reading always means the oracle, pool or feed itself failed.",
  "The team has no extra power over the recorder. The team's keeper pays gas for its readings like anyone else.",
  "ORADEX does not change, approve or block anything in the markets it reads. A reading is a record of what three sources said in one block; it is not a safety rating.",
];

/**
 * Team transactions shown on /evidence once they exist: hash + what it proves. Gas is read from each receipt at request time,
 * never typed here.
 */
export const EVIDENCE_TXS: { hash: string; what: string }[] = [];
