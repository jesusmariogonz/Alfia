import "server-only";
import { gunzipSync } from "node:zlib";
import { listSeriesBacktest } from "@/lib/aqr/db";
import type { ReturnSeries } from "./stats";
import { asJson } from "@/lib/aqr/json";

type Packed = { formato?: string; retornos?: string | null };

function unpack(packed: Packed): ReturnSeries | null {
  if (packed?.formato !== "gzip+base64+json" || !packed.retornos) return null;
  const raw = JSON.parse(gunzipSync(Buffer.from(packed.retornos, "base64")).toString("utf8"));
  if (!Array.isArray(raw.fechas) || raw.fechas.length < 2) return null;
  return { dates: raw.fechas, strategy: raw.estrategia, benchmark: raw.referencia };
}

/** Daily returns stored with each backtest, keyed by backtest result id.
 *  Older backtests did not record them and are simply absent. */
export async function getSeries(resultIds: number[]): Promise<Map<number, ReturnSeries>> {
  const out = new Map<number, ReturnSeries>();
  try {
    for (const row of await listSeriesBacktest(resultIds)) {
      const series = unpack(asJson(row.series) as Packed);
      if (series) out.set(row.backtest_result_id as number, series);
    }
  } catch (err) {
    console.error("AQR: could not read backtest series", err);
  }
  return out;
}
