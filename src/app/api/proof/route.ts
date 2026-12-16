import { BRAND, CHAIN, TOKEN } from "@/config/brand";
import { MORPHO, ORACLE_FACTORY, STOCK_FACTORY, V3_FACTORY } from "@/config/chainfacts";
import { CONTRACTS, EVIDENCE_TXS, PARAMS, POWERS, recorderLive } from "@/config/contracts";
import { RUNTIME } from "@/lib/abi";
import { allowPublic, tooMany } from "@/lib/guard";
import { SNAPSHOT } from "@/lib/markets";
import { getBoard } from "@/lib/server/board";
import { ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* GET /api/proof: everything the site claims, with the address or number that backs it. Nothing here is typed in by hand. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "proof", 20, 400))) return tooMany();
  const board = await getBoard().catch(() => null);
  return ok(
    {
      project: BRAND.name,
      chain: { name: CHAIN.name, id: CHAIN.id },
      token: { symbol: BRAND.symbol, address: TOKEN.isLive ? BRAND.ca : null, neededBySite: false },
      recorder: {
        deployed: recorderLive(),
        address: recorderLive() ? CONTRACTS.recorder : null,
        deployBlock: recorderLive() ? CONTRACTS.deployBlock : null,
        parameters: PARAMS,
        creationCodeSha256: RUNTIME.creationSha256,
        runtimeKeccak: RUNTIME.runtimeKeccak,
        constructorArgs: RUNTIME.args,
        powers: POWERS,
        totalReadings: board?.readings ?? null,
        teamTransactions: EVIDENCE_TXS,
      },
      contractsRead: { morpho: MORPHO, oracleFactory: ORACLE_FACTORY, uniswapV3Factory: V3_FACTORY, stockTokenFactory: STOCK_FACTORY },
      snapshot: SNAPSHOT.summary,
      board: board
        ? { readAtBlock: board.block, readAt: board.readAt, counts: board.counts, oldestFeedAge: board.oldestFeedAge, newMarketsSinceSnapshot: board.newMarketsSinceSnapshot }
        : "the chain could not be reached just now",
      limits: [
        "Prices are what each contract answered; a small gap between them is normal and a large one is not proof of manipulation.",
        "A 24/5 Chainlink stock feed pauses while the US market is closed, so its age grows over nights and weekends.",
        "Cost to move is a rough estimate from the pool's liquidity at one block; it ignores arbitrage and is never an attack recipe.",
        "Unknown oracles are contracts whose price source could not be read from public getters.",
        "A green market is not a safety guarantee.",
      ],
      sources: ["/board", "/market/<marketId>", "/method", "/evidence", "/api/board", "/api/market/<marketId>", "/api/health"],
    },
    30,
  );
}
