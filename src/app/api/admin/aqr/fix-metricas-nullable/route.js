import { NextResponse } from "next/server";
import postgres from "postgres";

/** Endpoint temporal para aplicar la migración 0018_metricas_backtest_nullable.sql
 *  contra AQR_DATABASE_URL -- usar y borrar. */
export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const db = postgres(process.env.AQR_DATABASE_URL, { ssl: "require", prepare: false });
  await db`alter table public.aqr_backtest_results alter column metricas drop not null`;
  const [{ is_nullable }] = await db`
    select is_nullable from information_schema.columns
    where table_name = 'aqr_backtest_results' and column_name = 'metricas'
  `;
  return NextResponse.json({ ok: true, is_nullable });
}
