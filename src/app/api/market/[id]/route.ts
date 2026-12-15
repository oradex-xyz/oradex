import { NextResponse } from "next/server";
import { allowPublic, tooMany } from "@/lib/guard";
import { getMarket } from "@/lib/server/market";
import { publicError } from "@/lib/server/public-error";
import { bad, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* GET /api/market/<marketId>: one market's three prices, cost to move its pool 10%, 24 h history and recorded readings. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await allowPublic(getStore(), request, "market", 20, 400))) return tooMany();
  const { id } = await params;
  if (!/^0x[0-9a-fA-F]{64}$/.test(id)) return bad("A market id is 0x followed by 64 hex characters.");
  try {
    const m = await getMarket(id);
    if (!m) return NextResponse.json({ error: "Not a stock-token market in this snapshot." }, { status: 404 });
    return ok(m, 30);
  } catch (e) {
    return NextResponse.json({ error: publicError("market", e) }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
