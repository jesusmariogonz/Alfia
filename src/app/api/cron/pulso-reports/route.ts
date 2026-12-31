import { NextRequest, NextResponse } from "next/server";
import {
  generarWeeklyOutlook,
  generarWeeklyReview,
  generarMonthlyReview,
  generarEconomiaSemanal,
  generarLoQueSeEspera,
} from "@/lib/analytics/pulso-reports";

const GENERADORES = {
  "weekly-outlook": generarWeeklyOutlook,
  "weekly-review": generarWeeklyReview,
  "monthly-review": generarMonthlyReview,
  "economia-semanal": generarEconomiaSemanal,
  "lo-que-se-espera": generarLoQueSeEspera,
} as const;

/**
 * Genera una de las piezas semanales/mensuales de Pulso de Mercado,
 * según ?tipo=. Mismo patrón de auth que /api/cron/market-regime.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const tipo = request.nextUrl.searchParams.get("tipo") as keyof typeof GENERADORES | null;
  const generador = tipo ? GENERADORES[tipo] : null;
  if (!generador) {
    return NextResponse.json(
      { error: `tipo inválido. Usa uno de: ${Object.keys(GENERADORES).join(", ")}` },
      { status: 400 },
    );
  }

  const reporte = await generador();
  if (!reporte) {
    return NextResponse.json({ published: false, reason: "No se pudo generar el reporte." });
  }

  return NextResponse.json({ published: true, tipo, periodo: reporte.periodo_inicio });
}
