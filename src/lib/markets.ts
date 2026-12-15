import data from "../../data/markets.json";
import type { IndexedMarket } from "@/lib/oracle";

/*
 * Market list snapshot, written by scripts/index-markets.mjs from the chain (CreateMarket logs, supply, official stock-token
 * check, oracle getters, Chainlink directory checked on chain, Uniswap v3 factory). Prices are never taken from it: they are
 * read live. Re-run the script to pick up new markets; the board also counts markets created after the snapshot block.
 */
export type Snapshot = {
  summary: {
    block: number;
    generatedAt: string;
    morphoMarkets: number;
    activeMarkets: number;
    activeOraclesWithObserve: number;
    stockMarkets: number;
    stocks: number;
    kinds: Record<string, number>;
    directoryFeeds: number;
  };
  markets: IndexedMarket[];
};

export const SNAPSHOT = data as unknown as Snapshot;
export const MARKETS = SNAPSHOT.markets;
export const marketById = (id: string) => MARKETS.find((m) => m.id.toLowerCase() === id.toLowerCase()) ?? null;
/** The market the one-click reader opens with: the TWAP market when one exists, else the largest by supply at snapshot time. */
export const TWAP_MARKETS = MARKETS.filter((m) => m.kind === "twap");
export const FIRST_TWAP = TWAP_MARKETS[0] ?? null;

export const KIND_WORD: Record<IndexedMarket["kind"], string> = {
  chainlink: "Chainlink feed",
  twap: "Pool TWAP",
  unknown: "Unknown",
};
