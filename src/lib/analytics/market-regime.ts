import { enIngles } from "@/lib/llm/idioma";
import { computeDailyReport } from "./daily-report";
import { descargar } from "./risk-meter";
import { getAnthropicClient } from "@/lib/ai/client";
import { resolveModel } from "@/lib/ai/router";
import { createAdminClient } from "@/lib/supabase/admin";
import { traducirContenidoConTimeout } from "@/lib/i18n/traducir-contenido";
import type { Locale } from "@/i18n/dictionaries";
import type { MarketRegimeReport, MarketRegimeScorecard } from "@/types/database";

function ultimoCambio(serie: Map<string, number>): number | null {
  const fechas = [...serie.keys()].sort();
  if (fechas.length < 2) return null;
  const actual = serie.get(fechas[fechas.length - 1]!)!;
  const previo = serie.get(fechas[fechas.length - 2]!)!;
  return actual / previo - 1;
}

async function cambioSimbolo(simbolo: string): Promise<number | null> {
  try {
    return ultimoCambio(await descargar(simbolo));
  } catch {
    return null;
  }
}

const SYSTEM_PROMPT =
  `Escribes el análisis interpretativo diario de Alfia, una plataforma de análisis financiero, en inglés, con datos concretos y cero relleno. Nunca dices 'compra' o 'vende' ni das recomendaciones de inversión — describes qué pasó y qué es razonable vigilar, dejando claro que es información educativa, no asesoría financiera regulada. Nunca inventas datos: usa únicamente los números que se te dan.

Responde ÚNICAMENTE con un objeto JSON válido, sin texto extra, con esta forma exacta:
{
  "queImportoHoy": string (2-3 párrafos, los hechos más relevantes del día y por qué importan),
  "scorecard": {
    "trend": {"simbolo": "↑"|"↓"|"→", "nota": string corta},
    "breadth": {"simbolo": "↑"|"↓"|"→", "nota": string corta},
    "momentum": {"simbolo": "↑"|"↓"|"→", "nota": string corta},
    "volatility": {"simbolo": "↑"|"↓"|"→", "nota": string corta},
    "rates": {"simbolo": "↑"|"↓"|"→", "nota": string corta},
    "usd": {"simbolo": "↑"|"↓"|"→", "nota": string corta}
  },
  "swing": string (1-2 párrafos: qué vigilar en los próximos días),
  "position": string (1-2 párrafos: temas de semanas/meses, tesis en construcción),
  "longTerm": string (1-2 párrafos: el panorama de fondo, meses/años)
}

Trend/Breadth/Momentum/Volatility/Rates/USD: usa el símbolo que mejor resuma la dirección reciente de cada dimensión con los datos dados (↑ sube/mejora, ↓ baja/empeora, → sin cambio claro), y la nota debe citar el dato concreto que lo justifica.`;

function construirPrompt(args: {
  breadthPct: number;
  spyDayPct: number | null;
  spyWeekPct: number | null;
  qqqDayPct: number | null;
  sentimentLabel: string | null;
  sectoresTexto: string;
  bondChangePct: number | null;
  goldChangePct: number | null;
  oilChangePct: number | null;
  vixCambio: number | null;
  tasaCambio: number | null;
  usdCambio: number | null;
  narrative: string[];
}): string {
  const pct = (n: number | null, digits = 2) => (n == null ? "sin dato" : `${(n * 100).toFixed(digits)}%`);
  return `Datos reales de hoy para tu análisis:
- S&P 500 (SPY): ${pct(args.spyDayPct)} en el día, ${pct(args.spyWeekPct)} en la semana.
- Nasdaq (QQQ): ${pct(args.qqqDayPct)} en el día.
- Amplitud de mercado (breadth): ${args.breadthPct.toFixed(0)}% de los activos del universo cerraron en verde.
- Sentimiento calculado: ${args.sentimentLabel ?? "sin dato"}.
- Sectores (promedio del día): ${args.sectoresTexto}.
- Bonos largo plazo (TLT): ${pct(args.bondChangePct)}.
- Oro (GLD): ${pct(args.goldChangePct)}.
- Petróleo (USO): ${pct(args.oilChangePct)}.
- VIX (volatilidad implícita): ${pct(args.vixCambio)} vs. el cierre anterior.
- Treasury a 10 años (rendimiento): ${pct(args.tasaCambio)} vs. el cierre anterior.
- Índice del dólar (DXY): ${pct(args.usdCambio)} vs. el cierre anterior.
- Notas ya calculadas: ${args.narrative.join(" ")}

Escribe el análisis del día con esta información, siguiendo exactamente el formato JSON indicado.`;
}

export async function generarMarketRegimeReport(): Promise<MarketRegimeReport | null> {
  const anthropic = getAnthropicClient();
  if (!anthropic) return null;

  const [report, vixCambio, tasaCambio, usdCambio] = await Promise.all([
    computeDailyReport(),
    cambioSimbolo("^VIX"),
    cambioSimbolo("^TNX"),
    cambioSimbolo("DX-Y.NYB"),
  ]);

  const spy = report.indices.find((i) => i.symbol === "SPY") ?? null;
  const qqq = report.indices.find((i) => i.symbol === "QQQ") ?? null;
  const sectoresTexto = report.sectors
    .map((s) => `${s.sector} ${(s.avgDayChangePct * 100).toFixed(1)}%`)
    .join(", ");

  const userPrompt = construirPrompt({
    breadthPct: report.breadthPct,
    spyDayPct: spy?.dayChangePct ?? null,
    spyWeekPct: spy?.weekChangePct ?? null,
    qqqDayPct: qqq?.dayChangePct ?? null,
    sentimentLabel: report.sentiment?.label ?? null,
    sectoresTexto,
    bondChangePct: report.bondChangePct,
    goldChangePct: report.goldChangePct,
    oilChangePct: report.oilChangePct,
    vixCambio,
    tasaCambio,
    usdCambio,
    narrative: report.narrative,
  });

  const response = await anthropic.messages.create({
    model: resolveModel("avanzado"),
    max_tokens: 2400,
    system: enIngles(SYSTEM_PROMPT),
    messages: [{ role: "user", content: userPrompt }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") return null;

  let parsed: {
    queImportoHoy: string;
    scorecard: MarketRegimeScorecard;
    swing: string;
    position: string;
    longTerm: string;
  };
  try {
    const jsonMatch = textBlock.text.match(/\{[\s\S]*\}/);
    parsed = JSON.parse(jsonMatch ? jsonMatch[0] : textBlock.text);
  } catch {
    return null;
  }
  if (!parsed?.queImportoHoy || !parsed?.scorecard) return null;

  return guardarMarketRegimeReport(parsed);
}

export async function guardarMarketRegimeReport(parsed: {
  queImportoHoy: string;
  scorecard: MarketRegimeScorecard;
  swing?: string;
  position?: string;
  longTerm?: string;
  contenidoEn?: MarketRegimeReport["contenido_en"];
}): Promise<MarketRegimeReport | null> {
  const admin = createAdminClient();
  const reportDate = new Date().toISOString().slice(0, 10);
  const { data, error } = await admin
    .from("market_regime_reports")
    .upsert(
      {
        report_date: reportDate,
        que_importo_hoy: parsed.queImportoHoy,
        scorecard: parsed.scorecard,
        swing: parsed.swing ?? "",
        position: parsed.position ?? "",
        long_term: parsed.longTerm ?? "",
        contenido_en: parsed.contenidoEn ?? null,
      },
      { onConflict: "report_date" },
    )
    .select()
    .single<MarketRegimeReport>();

  if (error || !data) return null;
  return data;
}

/**
 * Textos narrativos (que_importo_hoy/swing/position/long_term) de un
 * `market_regime_reports` en el locale activo. Mismo esquema de caché que
 * `getContenidoLocalizado` para `pulso_reports`: en "en" usa `contenido_en`
 * si ya existe, si no traduce (timeout corto) y cachea; fallback silencioso
 * al español si falla.
 */
export async function getMarketRegimeLocalizado(
  report: MarketRegimeReport,
  locale: Locale,
): Promise<NonNullable<MarketRegimeReport["contenido_en"]>> {
  const original = {
    que_importo_hoy: report.que_importo_hoy,
    swing: report.swing,
    position: report.position,
    long_term: report.long_term,
  };
  if (locale !== "en") return original;
  if (report.contenido_en) return report.contenido_en;

  const traducido = await traducirContenidoConTimeout(original);
  if (!traducido) return original;

  const admin = createAdminClient();
  await admin.from("market_regime_reports").update({ contenido_en: traducido }).eq("id", report.id);

  return traducido;
}

export async function getUltimoMarketRegimeReport(): Promise<MarketRegimeReport | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("market_regime_reports")
    .select("*")
    .order("report_date", { ascending: false })
    .limit(1)
    .maybeSingle<MarketRegimeReport>();
  return data ?? null;
}
