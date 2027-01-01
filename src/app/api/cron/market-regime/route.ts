import { NextRequest, NextResponse } from "next/server";
import { generarMarketRegimeReport, guardarMarketRegimeReport } from "@/lib/analytics/market-regime";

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

/**
 * Publica un reporte ya escrito (por ejemplo, por una sesión de Claude
 * Code Remote que investigó y redactó el contenido ella misma, sin pasar
 * por la API de Anthropic con cargo por token). Mismas reglas de
 * veracidad que el generador automático: no inventar cifras ni fuentes.
 */
export async function POST(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body?.queImportoHoy || !body?.scorecard) {
    return NextResponse.json(
      { error: "Faltan campos: queImportoHoy, scorecard (y opcionalmente swing, position, longTerm, contenidoEn)." },
      { status: 400 },
    );
  }

  const en = body.contenidoEn;
  const faltanEn = [
    ["que_importo_hoy", body.queImportoHoy],
    ["swing", body.swing],
    ["position", body.position],
    ["long_term", body.longTerm],
  ]
    .filter(([clave, es]) => es && !en?.[clave as string])
    .map(([clave]) => clave);
  if (!en?.scorecard_notas) faltanEn.push("scorecard_notas");
  if (faltanEn.length) {
    return NextResponse.json(
      {
        error:
          'Falta la versión en inglés. Reenvía todo e incluye `contenidoEn`: {"que_importo_hoy", "swing", "position", "long_term", "scorecard_notas": {"trend","breadth","momentum","volatility","rates","usd"}} traducido al inglés.',
        faltan: faltanEn,
      },
      { status: 400 },
    );
  }

  const report = await guardarMarketRegimeReport({
    queImportoHoy: body.queImportoHoy,
    scorecard: body.scorecard,
    swing: body.swing ?? "",
    position: body.position ?? "",
    longTerm: body.longTerm ?? "",
    contenidoEn: body.contenidoEn ?? null,
  });
  if (!report) {
    return NextResponse.json({ published: false, reason: "No se pudo guardar el reporte." }, { status: 500 });
  }
  return NextResponse.json({ published: true, date: report.report_date });
}
