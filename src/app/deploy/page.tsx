import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { CHAIN } from "@/config/brand";
import { PARAMS } from "@/config/contracts";
import { DeployPanel } from "@/components/deploy/DeployPanel";
import { RUNTIME } from "@/lib/abi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deploy OradexRecorder (local)", robots: { index: false, follow: false } };

// Owner tool, local only: on any public host this route is a 404.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export default async function DeployPage() {
  const host = (await headers()).get("host") ?? "";
  if (!LOCAL_HOST.test(host)) notFound();
  return (
    <div className="ox-wrap py-12">
      <h1 className="ox-h2">Deploy OradexRecorder</h1>
      <p className="ox-body mt-3 max-w-[760px]">
        Local owner tool. Sends the creation code from src/lib/contracts/bytecode.json with the constructor arguments below to {CHAIN.name} (chain id {CHAIN.id}) from your own wallet. After deployment, put the
        address, block and tx in src/config/contracts.ts (DEPLOYED) and run the explorer kit.
      </p>
      <dl className="ox-kv mt-6 max-w-[1100px]">
        {[
          ["morpho", PARAMS.morpho],
          ["v3Factory", PARAMS.v3Factory],
          ["blockSource (ArbSys)", PARAMS.blockSource],
          ["twapWindow (seconds)", String(PARAMS.twapWindow)],
          ["minGap (seconds)", String(PARAMS.minGap)],
          ["readGas", String(PARAMS.readGas)],
          ["constructor args (ABI)", RUNTIME.args],
          ["creation code sha256", RUNTIME.creationSha256],
          ["runtime keccak (mainnet args)", RUNTIME.runtimeKeccak],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="ox-label">{k}</dt>
            <dd className="ox-mono m-0 break-all text-[13px]" data-testid={k === "creation code sha256" ? "creation-sha" : undefined}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <DeployPanel />
    </div>
  );
}
