import { NextRequest, NextResponse } from "next/server";
import {
  generarWeeklyOutlook,
  generarWeeklyReview,
  generarMonthlyReview,
  generarEconomiaSemanal,
  generarLoQueSeEspera,
  guardarReporte,
} from "@/lib/analytics/pulso-reports";
import type { PulsoReportTipo } from "@/types/database";

const GENERADORES = {
  "weekly-outlook": generarWeeklyOutlook,
  "weekly-review": generarWeeklyReview,
  "monthly-review": generarMonthlyReview,
  "economia-semanal": generarEconomiaSemanal,
  "lo-que-se-espera": generarLoQueSeEspera,
} as const;

const TIPO_DB: Record<keyof typeof GENERADORES, PulsoReportTipo> = {
  "weekly-outlook": "weekly_outlook",
  "weekly-review": "weekly_review",
  "monthly-review": "monthly_review",
  "economia-semanal": "economia_semanal",
  "lo-que-se-espera": "lo_que_se_espera",
};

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

/**
 * Publica una pieza ya escrita (por una sesión de Claude Code Remote que
 * investigó y redactó el contenido ella misma, sin pasar por la API de
 * Anthropic con cargo por token -- mismo patrón que la síntesis
 * interpretativa de AQR). Mismas reglas de veracidad: no inventar cifras,
 * fechas ni fuentes; si algo no se confirmó, decirlo en el texto.
 */
export async function POST(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const tipo = body?.tipo as keyof typeof GENERADORES | undefined;
  if (!tipo || !TIPO_DB[tipo]) {
    return NextResponse.json(
      { error: `tipo inválido. Usa uno de: ${Object.keys(GENERADORES).join(", ")}` },
      { status: 400 },
    );
  }
  if (!body?.periodoInicio || !body?.periodoFin || !body?.contenido) {
    return NextResponse.json(
      { error: "Faltan campos: periodoInicio, periodoFin, contenido (y contenidoEn; opcionalmente postura)." },
      { status: 400 },
    );
  }

  // El sitio se publica en dos idiomas y no se traduce al vuelo: la versión en
  // inglés llega junto con la de español.
  const faltanEn = Object.keys(body.contenido).filter((k) => body.contenidoEn?.[k] === undefined);
  if (body.postura && !body.contenidoEn?.postura) faltanEn.push("postura");
  if (faltanEn.length) {
    return NextResponse.json(
      {
        error:
          "Falta la versión en inglés. Reenvía todo e incluye `contenidoEn`: las mismas llaves y estructura que `contenido`, traducidas al inglés (mismas cifras y fechas); si hay `postura`, va traducida en `contenidoEn.postura`.",
        faltan: faltanEn,
      },
      { status: 400 },
    );
  }

  const reporte = await guardarReporte(
    TIPO_DB[tipo],
    body.periodoInicio,
    body.periodoFin,
    body.contenido,
    body.postura ?? null,
    body.contenidoEn ?? null,
  );
  if (!reporte) {
    return NextResponse.json({ published: false, reason: "No se pudo guardar el reporte." }, { status: 500 });
  }
  return NextResponse.json({ published: true, tipo, periodo: reporte.periodo_inicio });
}
