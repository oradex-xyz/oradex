/*
 * Fixed Robinhood Chain (4663) addresses. Every address was read from the chain on 15 Dec 2026 (eth_getCode, getPool(),
 * description(), isMorphoChainlinkOracleV2(), tokenAddress(uid)); see referensi/REVIEW.txt.
 */

/** Morpho Blue singleton (lending markets). CreateMarket(id, params) is the event every market list starts from. */
export const MORPHO = "0x9d53d5e3bd5e8d4cbfa6db1ca238aea02e651010" as const;
export const CREATE_MARKET_TOPIC = "0xac4b2400f169220b0c0afdde7a0b32e775ba727ea1cb30b35f935cdaab8683ac" as const;
/** Morpho's Chainlink oracle factory: isMorphoChainlinkOracleV2(oracle) is true only for oracles it created. */
export const ORACLE_FACTORY = "0xb7c16f6f8cf531447bf27ca7220f981e79c9cdf2" as const;
/** Uniswap v3 factory on Robinhood Chain (the factory() of the pools Morpho TWAP oracles read). */
export const V3_FACTORY = "0x1f7d7550b1b028f7571e69a784071f0205fd2efa" as const;
/** Robinhood's stock-token factory and the code hash of every official stock token (a beacon proxy). */
export const STOCK_FACTORY = "0x4783c67b63de2b358ac5951a7d41f47a38f3c046" as const;
export const STOCK_CODEHASH = "0x6c1fdd40002dcb440c7fff6a84171404d279ccb057803b65826f7546acd65630" as const;
/** USDG (Paxos Global Dollar), 6 decimals, and WETH, 18 decimals: the two loan tokens of stock-collateral markets. */
export const USDG = "0x5fc5360d0400a0fd4f2af552add042d716f1d168" as const;
export const WETH = "0x0bd7d308f8e1639fab988df18a8011f41eacad73" as const;
/** Chainlink USDG / USD and ETH / USD standard proxies, 8 decimals: the only source of USD values on this site. */
export const USDG_USD_FEED = "0x61b7e5650328764b076a108eff5fa7282a1b9ad2" as const;
export const ETH_USD_FEED = "0x78f3556b67e17df817d51ef5a990cdaf09e8d3a9" as const;
/** ArbSys precompile (Arbitrum Nitro): arbBlockNumber() is the L2 block number. */
export const ARBSYS = "0x0000000000000000000000000000000000000064" as const;
export const MULTICALL3 = "0xca11bde05977b3631167028862be2a173976ca11" as const;

/** USD feed of each loan token. */
export const LOAN_USD_FEED: Record<string, string> = { [USDG]: USDG_USD_FEED, [WETH]: ETH_USD_FEED };
