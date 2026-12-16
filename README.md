# ORADEX

Every stock-token loan on Robinhood Chain is only as good as its price source. ORADEX puts each market's oracle next to the pool and the reference feed, and shows what it would cost to push a TWAP.

ORADEX is a read-only monitor for the lending markets on Robinhood Chain that take an official stock token as collateral. For each market it reads, from the chain and nothing else, the price the market's own oracle reports, the Uniswap v3 pool of the same pair (spot and 30-minute average), and the stock's published Chainlink feed, then shows the gaps between them, how old each source is, and for pool-average oracles how much capital a 10% move of the pool would take. A small contract, OradexRecorder, lets anyone write one of those readings on chain so the history does not depend on this website.

## Read this before anything else

- **What runs today.** The site at https://oradex.xyz reads every stock-token market of the Morpho Blue lending contracts on Robinhood Chain on each visit, with a 60-second cache: `/board` lists them with a status, `/market/<id>` shows the three prices, 24 hours of history and the cost-to-move walk, and the home page has a one-click "read a TWAP market now" that needs no wallet and sends nothing.
- **What the contract does.** `OradexRecorder` reads a market's oracle (always the oracle the lending contract names), a pool the Uniswap v3 factory confirms for the same pair, and a feed, and stores one reading per (market, pool, feed) at most every 50 minutes. It has no owner, no admin, no fee, no upgrade path and holds no funds. **It is deployed** on Robinhood Chain at `0x93c94a101911f4592c3e9d8ab0d1cb305a149a70` (16 December 2026, block 138874471) and its source is verified on the explorer. No reading has been recorded on mainnet yet; the "Preview" on a market page runs the same recorder code as a read-only `eth_call` and sends nothing.
- **What is planned and not built.** Deviation alerts and anything the $ORDX token might unlock are on `/roadmap` and `/token`, labelled Planned or Concept. An hourly keeper script exists (`keeper/`), runs as a dry run by default and is not running anywhere yet.
- **What nothing here claims.** A green status means the sources agree within 1% right now, nothing more. It is not a safety guarantee for any loan, any market or any token, and nothing in this repository promises a value for $ORDX.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages (`/`, `/board`, `/market/[id]`, `/method`, `/evidence`, `/roadmap`, `/token`) and API routes (`/api/board`, `/api/market/[id]`, `/api/proof`, `/api/health`, `/api/rpc`). |
| `src/components/` | Interface components: home sections, board table, market chart, record panel, wallet dialog. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `contracts.ts` (recorder address, constructor parameters), `evidence.ts` (dated test results shown on `/evidence`). |
| `src/lib/` | `oracle.ts` (decoders, price conversion, gaps, status rules, cost-to-move walk), `server/` (chain reads, caches), `relay.ts` (the RPC relay allowlist), and the tests next to them. |
| `data/markets.json` | Market list snapshot made by `scripts/index-markets.mjs` from the chain (no prices are taken from it). |
| `contracts/` | `src/OradexRecorder.sol` and Foundry tests (unit, hostile, fuzz, invariant, mainnet fork). |
| `keeper/` | `record-hourly.mjs`, the hourly keeper (dry run unless `--send`). |
| `scripts/` | `verify-deployment`, the contract artifact builder, the market indexer, the explorer kit, asset generation and the end-to-end scripts. |
| `public/` | Static images, icons and wallet logos. |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test --no-match-contract Fork
cd .. && bash scripts/fork-test.sh   # mainnet-fork tests against the official RPC
```

### What was checked for this snapshot

15 December 2026 (UTC), Node.js 25.8.2, forge 1.5.1:

- `npm run typecheck`: exit 0. `npm run lint`: 0 errors. `npm test`: 48 pass, 0 fail.
- `npm run build`: 21 routes (pages, API routes, icons, sitemap, robots, manifest, `llms.txt`).
- `forge test --no-match-contract Fork`: 31 passed (unit 12, hostile 12, fuzz 3 at 512 runs, invariant 4 at 64 runs × 48 calls).
- `bash scripts/fork-test.sh`: 8 passed on a Robinhood Chain mainnet fork. Deployment cost 1,621,145 gas; one reading 147,207 gas
  (oracle only) to 288,790 gas (custom oracle), 256,607 gas for the pool-average market, 692,346 gas for `recordMany` of three
  (execution gas, cold reads; base fee and the L1 data fee come on top).
- Browser checks (`scripts/e2e-browser.mjs`, anvil fork of mainnet, a stand-in EIP-6963 wallet): 37 of 38 passed. The one failure
  was horizontal overflow of `/method` at 360 px; it was fixed afterwards and rechecked at 360, 390 and 1440 px on every page with
  the same overflow test, not with a second full run.
- `npm run verify-deployment` against a deployment on the same kind of fork: 8 of 8 checks passed.
- `node keeper/record-hourly.mjs` dry run against mainnet: 114 markets in 12 batches, about 20.3 million gas for one hourly run.

16 December 2026 (UTC), after the mainnet deployment:

- `npm run verify-deployment -- --recorder 0x93c94a101911f4592c3e9d8ab0d1cb305a149a70 --tx 0x17e635315e96af2327a17c09d656e2ce4aa4f849ee536c58d1d68dd756bf06b6`:
  8 of 8 checks passed (chain id, code present, creation transaction created that address, creation code equal to this
  repository's build, constructor arguments, parameters read back, runtime code, `read()` of the pool-average NVDA market with
  flags 7). The deployment used 1,632,454 gas (receipt).
- Source verified on https://robinhoodchain.blockscout.com (standard JSON input from `scripts/explorer-kit.mjs`).
- Browser checks (`scripts/e2e-browser.mjs`) rerun in full on a fresh anvil fork of mainnet: 39 of 39 passed, including
  `/method` at 360 px and a new check that `/deploy` is gone (404 even on localhost).

Not run: a recorded reading on mainnet, and the keeper with `--send`.

## Look at the site

The live site is https://oradex.xyz; project updates are posted on X at https://x.com/oradex_xyz. To run it yourself:

```
npm install
npm run build
npm start
```

Open http://localhost:7320. With no configuration every page reads the official Robinhood Chain RPC and works. Optional: `ROBINHOOD_RPC_URL` (an `https://` RPC URL) for server reads, `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (32 hex characters; without it the wallet dialog shows WalletConnect as "Not configured on this site yet"), `REDIS_URL` (`redis://` or `rediss://`) for a cache and rate limit shared across instances.

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| OradexRecorder | `0x93c94a101911f4592c3e9d8ab0d1cb305a149a70` | [Blockscout](https://robinhoodchain.blockscout.com/address/0x93c94a101911f4592c3e9d8ab0d1cb305a149a70?tab=contract) (source verified; deployed 16 Dec 2026, block 138874471, [creation transaction](https://robinhoodchain.blockscout.com/tx/0x17e635315e96af2327a17c09d656e2ce4aa4f849ee536c58d1d68dd756bf06b6)) |

Constructor arguments: the Morpho Blue singleton `0x9d53d5e3bd5e8d4cbfa6db1ca238aea02e651010`, the Uniswap v3 factory `0x1f7d7550b1b028f7571e69a784071f0205fd2efa`, the ArbSys precompile `0x…0064` as block source, a TWAP window of 1800 s, a minimum gap of 3000 s and 250,000 gas per outside read. A reading stores the oracle price, the pool's TWAP tick and mean liquidity, the feed answer and its update time, three flags (oracle, pool, feed answered), the L2 block and the time. A source that fails is stored as failed, never as zero. The creation code is 7,832 bytes, sha256 `43c35ef588a0cd96633a93c1457c7748add24db06e9b936d08f2c02287183e17`.

## Verify a deployment

```
npm run verify-deployment -- --recorder 0x… --tx 0x…
```

The script checks the chain id, that the creation transaction carries this repository's compiled bytecode and created that address, that the constructor arguments and the values read back equal `src/config/contracts.ts`, that the runtime code matches, and that `read()` answers for the pool-average market. It prints PASS or FAIL per check. `node scripts/explorer-kit.mjs --solc <path to solc 0.8.30>` rebuilds the explorer's standard JSON input and checks it compiles to the same creation code.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect. If a transaction from MetaMask never reaches the chain, set the network's default RPC to the URL above.

## Data sources and limits

- **Robinhood Chain RPC** only. Prices come from the oracle contracts, the pools (`slot0`, `observe`, `ticks`) and the Chainlink feeds; USD values use only the USDG/USD and ETH/USD feeds. There is no price API.
- **Market list.** `data/markets.json` is a snapshot of the lending contract's `CreateMarket` logs; the board also counts markets created after the snapshot and says so. Re-run `node scripts/index-markets.mjs` to refresh it.
- **Oracle kinds.** A market's oracle is called Chainlink when the feed it names is a published feed, pool average when it exposes a pool and window the factory confirms, and unknown otherwise. Unknown is not a judgement; it means the method cannot see inside it.
- **Cost to move** walks the pool's initialized ticks from the current price to ±10% and adds the pool fee. It ignores other pools, arbitrage and the time a move must be held, so it is a floor on effort, not a price.
- **Caches.** Board 60 s, market page 45 s, single flight per key. A source that does not answer is shown as "—" and the row says why; nothing is filled in.
- **Rate limits.** Every `/api` route is rate limited; the RPC relay accepts only fixed-size reads of known contracts and functions, with a gas cap.

## Token

$ORDX is the ORADEX token on Robinhood Chain. Contract address: `0xed8c75d2b683bf92c9a9ec4b77b4a2fa4be11ccd` (launched on Pons; the only address, also shown on https://oradex.xyz/token). It has no promised value. Token features (for example access to deviation alerts) are a Concept on `/token` and are not built.

## Deploy your own

1. Import the repository into a Next.js host (framework preset Next.js, root `./`), or build the `Dockerfile` (it listens on 7320).
2. Optional environment variables (names and formats only):

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | server reads and the `/api/rpc` relay | `https://…` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect in the wallet dialog | 32 hex characters |
| `REDIS_URL` (or `KV_REDIS_URL`) | shared cache and rate limit | `redis://…` or `rediss://…` |
| `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | REST alternative to `REDIS_URL` | `https://…` + token |
| `STORE_KEY_PREFIX` | key prefix in a shared Redis | text, default `oradex:` |
| `TRUST_PROXY_HEADERS` | believe the reverse proxy's `x-forwarded-for` (not needed on Vercel) | `1` |

3. After the deploy check `/` (200), `/api/health` (`"ok":true`), `/api/board` (JSON with `counts`).
4. Contract (only if you want your own recorder): deploy `OradexRecorder` with the arguments above, for example with `forge create` in `contracts/`, put the address, block and transaction in `src/config/contracts.ts`, then run `npm run verify-deployment`.
5. Keeper: `node keeper/record-hourly.mjs` prints the plan; `ORADEX_KEEPER_KEY_PATH=<path to a file with one 0x private key> node keeper/record-hourly.mjs --send` sends it. Use a wallet that only pays gas.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. The contract, the API routes (especially the RPC relay) and transaction building are in scope; wallets, RPC providers, explorers, oracles, pools and lending contracts run by others are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). The fonts DM Sans, DM Mono and Inter Tight are self-hosted under the SIL Open Font License (`src/fonts/OFL-*.txt`). Wallet logos in `public/wallets/` belong to their projects and are used only to identify the wallet. The ORADEX name, logo and artwork belong to the project and are not licensed for reuse as a brand.
