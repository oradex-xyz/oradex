import { BRAND, explorerAddress, explorerTx, hasGithub } from "@/config/brand";
import { ARBSYS, ETH_USD_FEED, MORPHO, MULTICALL3, ORACLE_FACTORY, STOCK_FACTORY, USDG_USD_FEED, V3_FACTORY } from "@/config/chainfacts";
import { CONTRACTS, DEPLOYED, EVIDENCE_TXS, PARAMS, POWERS, recorderLive } from "@/config/contracts";
import { CHECKED } from "@/config/evidence";
import { PageHead } from "@/components/site/PageHead";
import { RUNTIME } from "@/lib/abi";
import { FIRST_TWAP, SNAPSHOT } from "@/lib/markets";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/evidence",
  title: "Evidence: the recorder contract, tests and every address | ORADEX",
  description: "The OradexRecorder contract, its fixed parameters and powers, the tests that were run with their numbers, measured gas, and every contract address the site reads.",
});

const Row = ({ k, children, id }: { k: string; children: React.ReactNode; id?: string }) => (
  <div>
    <dt className="ox-label">{k}</dt>
    <dd className="m-0 min-w-0 break-all text-[14px]" data-testid={id}>
      {children}
    </dd>
  </div>
);
const A = ({ a }: { a: string }) => (
  <a className="ox-link ox-mono text-[13px]" href={explorerAddress(a)} target="_blank" rel="noreferrer">
    {a}
  </a>
);
const g = (n: number) => (n ? `${n.toLocaleString("en-US")} gas` : "measured at the next fork run");

export default function EvidencePage() {
  const c = CHECKED;
  return (
    <>
      <PageHead kicker="Evidence" title="What runs, and the proof." muted="Every address, every test.">
        <p>Each claim on this site leads here or to /api/proof. Addresses open on the explorer; numbers are what the runs printed.</p>
      </PageHead>
      <div className="ox-wrap grid gap-16 pb-24">
        <section className="grid gap-6" data-reveal>
          <h2 className="ox-h3">OradexRecorder</h2>
          <dl className="ox-kv">
            <Row k="Address" id="ev-recorder">
              {recorderLive() ? <A a={CONTRACTS.recorder} /> : "Not deployed yet. The code is written and tested; deployment is up to the owner."}
            </Row>
            <Row k="Deploy transaction">{DEPLOYED.deployTx ? <a className="ox-link ox-mono text-[13px]" href={explorerTx(DEPLOYED.deployTx)} target="_blank" rel="noreferrer">{DEPLOYED.deployTx}</a> : "none yet"}</Row>
            {recorderLive() ? (
              <>
                <Row k="Deploy block">{CONTRACTS.deployBlock.toLocaleString("en-US")}</Row>
                <Row k="Deploy gas (receipt)">{g(DEPLOYED.deployGas)}</Row>
                <Row k="Source on the explorer">{DEPLOYED.verified ? "Verified (the explorer compiled the source to the same code)" : "Not verified yet"}</Row>
              </>
            ) : null}
            <Row k="Creation code sha256" id="ev-sha">
              <span className="ox-mono text-[13px]">{RUNTIME.creationSha256}</span>
            </Row>
            <Row k="Runtime keccak (mainnet arguments)">
              <span className="ox-mono text-[13px]">{RUNTIME.runtimeKeccak}</span>
            </Row>
            <Row k="Constructor parameters">
              <span className="ox-mono text-[13px]">
                morpho {PARAMS.morpho.slice(0, 10)}…, v3Factory {PARAMS.v3Factory.slice(0, 10)}…, blockSource {PARAMS.blockSource.slice(0, 6)}…64, twapWindow {PARAMS.twapWindow} s, minGap {PARAMS.minGap} s, readGas {PARAMS.readGas.toLocaleString("en-US")}
              </span>
            </Row>
            <Row k="Compiler">solc 0.8.30, optimizer 500 runs, EVM cancun</Row>
          </dl>
          <ul className="grid gap-2">
            {POWERS.map((p) => (
              <li key={p} className="ox-note">
                {p}
              </li>
            ))}
          </ul>
          <p className="text-[14px] text-muted">
            Check a deployment yourself with <span className="ox-mono">npm run verify-deployment -- --recorder &lt;address&gt; --tx &lt;deploy tx&gt;</span>: it compares the creation code on chain with this repository&apos;s build, byte for byte, and reads back every parameter.
            {hasGithub ? (
              <>
                {" "}
                Source:{" "}
                <a className="ox-link" href={BRAND.github} target="_blank" rel="noreferrer">
                  {BRAND.github}
                </a>
                .
              </>
            ) : null}
          </p>
        </section>

        <section className="grid gap-6" data-reveal>
          <h2 className="ox-h3">Tests run for this build ({c.date})</h2>
          <dl className="ox-kv four" data-testid="ev-tests">
            <Row k="Contract unit tests">{c.forge.unit} passed</Row>
            <Row k="Hostile-input tests">{c.forge.hostile} passed</Row>
            <Row k="Fuzz tests">
              {c.forge.fuzz} passed, {c.fuzzRuns} runs each
            </Row>
            <Row k="Invariant tests">
              {c.forge.invariant} passed, {c.invariantRuns}
            </Row>
            <Row k="Mainnet-fork tests">{c.forge.fork} passed against live Robinhood Chain state</Row>
            <Row k="Site tests">{c.npm ? `${c.npm} passed` : "run at the next full check"}</Row>
            <Row k="Browser end-to-end">{c.e2e ? `${c.e2e} checks passed on a local chain with a stand-in wallet` : "run at the next full check"}</Row>
            <Row k="Not yet done">{recorderLive() ? (EVIDENCE_TXS.length ? "See the team transactions below." : "The first recorded reading on mainnet; the hourly keeper is not running yet.") : "Mainnet deployment and the first recorded reading."}</Row>
          </dl>
          <h3 className="ox-label pt-2">Gas measured on a mainnet fork</h3>
          <dl className="ox-kv four" data-testid="ev-gas">
            <Row k="Deploy (fork test)">{g(c.gas.deploy)}</Row>
            <Row k={`record, ${FIRST_TWAP?.symbol ?? "TWAP"} pool-average market`}>{g(c.gas.recordTwap)}</Row>
            <Row k="record, standard-factory market">{g(c.gas.recordChainlinkFactory)}</Row>
            <Row k="record, custom-oracle market">{g(c.gas.recordCustom)}</Row>
            <Row k="record, oracle only">{g(c.gas.recordOracleOnly)}</Row>
            <Row k="recordMany, 3 markets">{g(c.gas.recordMany3)}</Row>
          </dl>
          <p className="text-[13px] text-muted">Record figures are execution gas inside the tests; the 21,000 base, call data and the L1 data fee come on top. A cold call reads the lending contract, the pool factory, the pool and the feed for the first time in the transaction, which is most of the cost. In a batch of ten the keeper&apos;s dry run shows about 170,000 to 190,000 gas per market.</p>
        </section>

        <section className="grid gap-6" data-reveal>
          <h2 className="ox-h3">Team transactions</h2>
          {EVIDENCE_TXS.length ? (
            <ul className="grid gap-2">
              {EVIDENCE_TXS.map((t) => (
                <li key={t.hash} className="ox-note">
                  <a className="ox-link ox-mono text-[13px]" href={explorerTx(t.hash)} target="_blank" rel="noreferrer">
                    {t.hash}
                  </a>{" "}
                  {t.what}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">{recorderLive() ? "None yet. Readings recorded by the team are listed here with their hashes." : "None yet. They are listed here with their hashes once the recorder is deployed and used."}</p>
          )}
        </section>

        <section className="grid gap-6" data-reveal>
          <h2 className="ox-h3">Contracts read</h2>
          <dl className="ox-kv">
            <Row k="Lending contract">
              <A a={MORPHO} />
            </Row>
            <Row k="Standard oracle factory">
              <A a={ORACLE_FACTORY} />
            </Row>
            <Row k="Uniswap v3 factory">
              <A a={V3_FACTORY} />
            </Row>
            <Row k="Stock-token factory">
              <A a={STOCK_FACTORY} />
            </Row>
            <Row k="USDG / USD feed">
              <A a={USDG_USD_FEED} />
            </Row>
            <Row k="ETH / USD feed">
              <A a={ETH_USD_FEED} />
            </Row>
            <Row k="ArbSys (L2 block number)">
              <A a={ARBSYS} />
            </Row>
            <Row k="Multicall3">
              <A a={MULTICALL3} />
            </Row>
          </dl>
          <p className="text-[14px] text-muted">
            Market list: snapshot block {SNAPSHOT.summary.block.toLocaleString("en-US")}, {SNAPSHOT.summary.stockMarkets} markets, written by scripts/index-markets.mjs. Every market, oracle, pool and feed address is on its market page and in /llms.txt.
          </p>
        </section>
      </div>
    </>
  );
}
