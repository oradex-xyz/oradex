import "server-only";
import { decodeFunctionResult, encodeFunctionData, type Abi } from "viem";
import { MULTICALL3 } from "@/config/chainfacts";
import { rpc } from "@/lib/feeds/rpc";
import type { Call } from "@/lib/oracle";

const AGG3 = [
  {
    type: "function",
    name: "aggregate3",
    stateMutability: "payable",
    inputs: [{ name: "calls", type: "tuple[]", components: [{ name: "target", type: "address" }, { name: "allowFailure", type: "bool" }, { name: "callData", type: "bytes" }] }],
    outputs: [{ name: "returnData", type: "tuple[]", components: [{ name: "success", type: "bool" }, { name: "returnData", type: "bytes" }] }],
  },
] as const satisfies Abi;

/**
 * Runs read calls through Multicall3 (one eth_call per 120 calls, each allowed to fail on its own). A failed or empty answer is
 * null. Each chunk carries a gas cap so one heavy oracle cannot make the whole chunk fail.
 */
export async function multicall(calls: Call[], block: string = "latest"): Promise<(string | null)[]> {
  const out: (string | null)[] = [];
  for (let i = 0; i < calls.length; i += 120) {
    const chunk = calls.slice(i, i + 120);
    const data = encodeFunctionData({ abi: AGG3, functionName: "aggregate3", args: [chunk.map((c) => ({ target: c.to as `0x${string}`, allowFailure: true, callData: c.data as `0x${string}` }))] });
    const raw = await rpc<`0x${string}`>("eth_call", [{ to: MULTICALL3, data, gas: "0x5f5e100" }, block]);
    const res = decodeFunctionResult({ abi: AGG3, functionName: "aggregate3", data: raw }) as readonly { success: boolean; returnData: `0x${string}` }[];
    for (const r of res) out.push(r.success && r.returnData.length > 2 ? r.returnData : null);
  }
  return out;
}

export async function blockNumber(): Promise<number> {
  return Number(BigInt(await rpc<string>("eth_blockNumber", [])));
}
