import type { Abi } from "viem";
import recorderAbi from "@/lib/contracts/recorder-abi.json";
import runtime from "@/lib/contracts/runtime.json";

/** OradexRecorder, from the forge build (scripts/contracts-artifacts.mjs). */
export const RECORDER_ABI = recorderAbi as Abi;

/**
 * Runtime code the constructor produces with the mainnet parameters (read with a creation eth_call by
 * scripts/contracts-artifacts.mjs). Placed at VIRTUAL_RECORDER for read-only previews while the recorder is not deployed.
 */
export const RUNTIME = runtime as {
  creationSha256: string;
  morpho: string;
  v3Factory: string;
  blockSource: string;
  twapWindow: number;
  minGap: number;
  readGas: number;
  args: string;
  runtimeKeccak: string;
  runtime: `0x${string}`;
};
