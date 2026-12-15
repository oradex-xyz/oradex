import { BRAND, CHAIN, TOKEN, hasGithub } from "@/config/brand";
import { MORPHO, STOCK_FACTORY, V3_FACTORY } from "@/config/chainfacts";
import { CONTRACTS, PARAMS, POWERS, recorderLive, recorderSentence } from "@/config/contracts";
import { RUNTIME } from "@/lib/abi";
import { KIND_WORD, MARKETS, SNAPSHOT } from "@/lib/markets";
import { LIMITS } from "@/lib/seo";

export const dynamic = "force-static";

export function GET() {
  const s = SNAPSHOT.summary;
  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.description} ${recorderSentence()}`,
    "",
    `Chain: ${CHAIN.name} (chain id ${CHAIN.id}).`,
    "",
    "## What the board reads, per market",
    `- The market's oracle price(), from the Morpho Blue lending contracts on Robinhood Chain (${MORPHO}).`,
    `- The Uniswap v3 pool of the same pair, from the factory (${V3_FACTORY}): spot price and a ${PARAMS.twapWindow}-second average from observe().`,
    "- The stock's published Chainlink feed (latestRoundData), with its heartbeat and trading hours.",
    "- Gaps between the three in percent, the feed's age, and for pool-average (TWAP) oracles a rough cost to move the pool 10%.",
    `- Scope: lending markets whose collateral is an official stock token (code hash and the stock-token factory ${STOCK_FACTORY}), snapshot block ${s.block}: ${s.stockMarkets} markets, ${s.stocks} stocks.`,
    "",
    "## OradexRecorder",
    recorderLive() ? `- Address: ${CONTRACTS.recorder} (deploy block ${CONTRACTS.deployBlock}).` : "- Not deployed yet.",
    `- Parameters: window ${PARAMS.twapWindow} s, gap ${PARAMS.minGap} s per (market, pool, feed), ${PARAMS.readGas} gas per outside read.`,
    `- Creation code sha256: ${RUNTIME.creationSha256}.`,
    ...POWERS.map((p) => `- ${p}`),
    "",
    `## Markets (${MARKETS.length})`,
    ...MARKETS.map((m) => `- ${m.symbol}/${m.loanSymbol} (${KIND_WORD[m.kind]}): ${BRAND.url}/market/${m.id}`),
    "",
    "## Limits",
    LIMITS,
    "",
    "## Pages",
    `- ${BRAND.url}/board`,
    `- ${BRAND.url}/market/<marketId>`,
    `- ${BRAND.url}/method`,
    `- ${BRAND.url}/evidence`,
    `- ${BRAND.url}/api/board`,
    `- ${BRAND.url}/api/proof`,
    "",
    "## Token",
    TOKEN.isLive ? `${BRAND.symbol}: ${BRAND.ca}. Nothing on the site needs it.` : `${BRAND.symbol}: not launched yet. Nothing on the site needs it.`,
    ...(BRAND.hasX ? [`X: ${BRAND.x}`] : []),
    ...(hasGithub ? [`Source: ${BRAND.github}`] : []),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
