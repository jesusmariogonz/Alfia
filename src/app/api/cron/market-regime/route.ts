import { NextRequest, NextResponse } from "next/server";
import { generarMarketRegimeReport } from "@/lib/analytics/market-regime";

/**
 * Genera el análisis diario interpretativo (Qué importó hoy, Market
 * Regime, Swing/Position/Long Term) una vez al día después del cierre,
 * mismo patrón que /api/cron/deep-report. Sobreescribe si ya existía
 * hoy (útil para pruebas manuales sin duplicar filas).
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const report = await generarMarketRegimeReport();
  if (!report) {
    return NextResponse.json({ published: false, reason: "No se pudo generar el reporte." });
  }

  return NextResponse.json({ published: true, date: report.report_date });
}
