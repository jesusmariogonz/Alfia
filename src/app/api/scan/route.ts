import { NextRequest, NextResponse } from "next/server";
import { runScan, TIMEFRAMES, type Timeframe } from "@/lib/scan/scan";

/** Public, free (no AI calls). Cached at the CDN for five minutes so repeated
 *  visits do not run the function or count against origin transfer. */
export async function GET(request: NextRequest) {
  const symbol = (request.nextUrl.searchParams.get("symbol") ?? "SPY").toUpperCase();
  const timeframe = (request.nextUrl.searchParams.get("tf") ?? "5m") as Timeframe;
  if (!Object.hasOwn(TIMEFRAMES, timeframe)) {
    return NextResponse.json({ error: "Unknown timeframe." }, { status: 400 });
  }
  const scan = await runScan(symbol, timeframe).catch((err) => {
    console.error("scan", symbol, timeframe, err.message || err);
    return null;
  });
  if (!scan) {
    return NextResponse.json({ error: "No intraday data for this symbol right now." }, { status: 502 });
  }
  return NextResponse.json(scan, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" } });
}
