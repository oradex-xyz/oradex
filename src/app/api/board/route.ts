import { allowPublic, tooMany } from "@/lib/guard";
import { getBoard } from "@/lib/server/board";
import { publicError } from "@/lib/server/public-error";
import { ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* GET /api/board: every stock-token market of the snapshot with its oracle, pool and feed prices read live (cached 60 s). */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "board", 30, 600))) return tooMany();
  try {
    return ok(await getBoard(), 30);
  } catch (e) {
    return NextResponse.json({ error: publicError("board", e) }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
