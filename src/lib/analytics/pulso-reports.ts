/* ============================================================
   Piezas semanales/mensuales de "Pulso de Mercado" (Weekly Outlook,
   Weekly Review, Monthly Review, Economía semanal, "Lo que se espera
   esta semana"). El "Daily" equivalente ya vive en market-regime.ts;
   este archivo no lo duplica.

   Adaptado de los prompts originales de jgonzalez.app (ver sesión):
   ahí los escribía una sesión de Claude Code Remote con WebSearch en
   vivo, sin datos estructurados. Aquí se genera por API de Anthropic
   con datos reales que Alfia ya calcula (índices, VIX, bonos, DXY,
   sentimiento, sectores) — la regla de veracidad se mantiene: el
   prompt nunca recibe permiso de inventar una cifra, y si Alfia no
   tiene un dato (calendario económico/earnings con fecha confirmada,
   consensos de analistas), el prompt lo dice explícitamente en vez de
   simularlo.

   Nota de alcance: a diferencia del original, aquí NO hay calendario
   económico/earnings con fechas confirmadas (Alfia no tiene esa
   fuente de datos todavía) — las secciones "Macro Calendar"/"Earnings
   Calendar" del Weekly Outlook y las proyecciones con fecha de
   "Lo que se espera" se piden igual, pero el prompt instruye a dejar
   "sin calendario confirmado disponible" en vez de inventar fechas.
   Tampoco hay tarjeta social ni imagen de portada generada por IA
   (Alfia no tiene ese pipeline) -- las páginas usan el mismo patrón
   visual que swing/position/long-term.
   ============================================================ */

import { enIngles } from "@/lib/llm/idioma";
import { computeDailyReport } from "./daily-report";
import { descargar } from "./risk-meter";
import { getAnthropicClient } from "@/lib/ai/client";
import { resolveModel } from "@/lib/ai/router";
import { createAdminClient } from "@/lib/supabase/admin";
import { traducirContenidoConTimeout } from "@/lib/i18n/traducir-contenido";
import type { Locale } from "@/i18n/dictionaries";
import type { PulsoReport, PulsoReportTipo } from "@/types/database";

const REGLA_VERACIDAD =
  "Nunca inventas cifras, fechas ni fuentes. Usa únicamente los datos reales que se te dan. " +
  "Si para alguna sección no hay un dato confiable disponible, dilo explícitamente " +
  "('sin calendario confirmado disponible', 'sin dato', etc.) en vez de simularlo. " +
  "Nunca dices 'compra' o 'vende' ni das recomendaciones de inversión -- esto es " +
  "información educativa, no asesoría financiera regulada.";

const REGLA_ANTI_RELLENO =
  "Cada dato, cifra o conclusión se menciona UNA sola vez, en la sección donde mejor " +
  "aporte. No repitas con otras palabras algo ya dicho en una sección anterior -- si " +
  "no hay nada nuevo que aportar en una sección para este periodo en particular, hazla " +
  "más corta en vez de rellenar.";

function pct(n: number | null, digits = 2): string {
  return n == null ? "sin dato" : `${(n * 100).toFixed(digits)}%`;
}

function serieCambio(serie: Map<string, number>, diasAtras: number): number | null {
  const fechas = [...serie.keys()].sort();
  if (fechas.length < diasAtras + 1) return null;
  const actual = serie.get(fechas[fechas.length - 1]!)!;
  const previo = serie.get(fechas[fechas.length - 1 - diasAtras]!)!;
  return actual / previo - 1;
}

async function cambioSimbolo(simbolo: string, diasAtras: number): Promise<number | null> {
  try {
    return serieCambio(await descargar(simbolo), diasAtras);
  } catch {
    return null;
  }
}

/** Variaciones reales de índices/VIX/bonos/DXY sobre una ventana de N días de trading. */
async function datosMercado(diasAtras: number) {
  const [report, spyCambio, qqqCambio, vixCambio, tasaCambio, usdCambio, oroCambio, petroleoCambio] =
    await Promise.all([
      computeDailyReport(),
      cambioSimbolo("SPY", diasAtras),
      cambioSimbolo("QQQ", diasAtras),
      cambioSimbolo("^VIX", diasAtras),
      cambioSimbolo("^TNX", diasAtras),
      cambioSimbolo("DX-Y.NYB", diasAtras),
      cambioSimbolo("GLD", diasAtras),
      cambioSimbolo("USO", diasAtras),
    ]);

  const sectoresTexto = report.sectors
    .map((s) => `${s.sector} ${(s.avgDayChangePct * 100).toFixed(1)}% (hoy)`)
    .join(", ");

  return `Variaciones reales en la ventana (${diasAtras} días de trading):
- S&P 500 (SPY): ${pct(spyCambio)}.
- Nasdaq (QQQ): ${pct(qqqCambio)}.
- VIX (volatilidad implícita): ${pct(vixCambio)}.
- Treasury a 10 años (rendimiento): ${pct(tasaCambio)}.
- Índice del dólar (DXY): ${pct(usdCambio)}.
- Oro (GLD): ${pct(oroCambio)}.
- Petróleo (USO): ${pct(petroleoCambio)}.
- Sentimiento calculado hoy: ${report.sentiment?.label ?? "sin dato"}.
- Sectores (variación de hoy, como referencia del cierre más reciente): ${sectoresTexto}.
- Notas ya calculadas por Alfia: ${report.narrative.join(" ")}
- Calendario económico/earnings con fecha confirmada: Alfia todavía no tiene esta fuente de datos -- déjalo explícito como "sin calendario confirmado disponible", nunca inventes fechas ni eventos.`;
}

function rangoSemanaAnterior(hoy: Date): { inicio: string; fin: string } {
  const fin = new Date(hoy);
  const inicio = new Date(hoy);
  inicio.setDate(inicio.getDate() - 6);
  return { inicio: inicio.toISOString().slice(0, 10), fin: fin.toISOString().slice(0, 10) };
}

function rangoSemanaSiguiente(hoy: Date): { inicio: string; fin: string } {
  const inicio = new Date(hoy);
  inicio.setDate(inicio.getDate() + 1);
  const fin = new Date(inicio);
  fin.setDate(fin.getDate() + 6);
  return { inicio: inicio.toISOString().slice(0, 10), fin: fin.toISOString().slice(0, 10) };
}

function rangoMesAnterior(hoy: Date): { inicio: string; fin: string } {
  const fin = new Date(hoy.getFullYear(), hoy.getMonth(), 0);
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  return { inicio: inicio.toISOString().slice(0, 10), fin: fin.toISOString().slice(0, 10) };
}

async function piezasAnteriores(tipo: PulsoReportTipo, n = 2): Promise<string> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("pulso_reports")
    .select("periodo_inicio, contenido")
    .eq("tipo", tipo)
    .order("periodo_inicio", { ascending: false })
    .limit(n);
  if (!data || data.length === 0) return "No hay piezas anteriores de esta serie todavía.";
  return data
    .map((d) => `Periodo ${d.periodo_inicio}: ${JSON.stringify(d.contenido).slice(0, 600)}...`)
    .join("\n");
}

async function llamarClaudeJson(system: string, userPrompt: string): Promise<Record<string, unknown> | null> {
  const anthropic = getAnthropicClient();
  if (!anthropic) return null;
  const response = await anthropic.messages.create({
    model: resolveModel("avanzado"),
    max_tokens: 3000,
    system: enIngles(system),
    messages: [{ role: "user", content: userPrompt }],
  });
  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") return null;
  try {
    const jsonMatch = textBlock.text.match(/\{[\s\S]*\}/);
    return JSON.parse(jsonMatch ? jsonMatch[0] : textBlock.text);
  } catch {
    return null;
  }
}

export async function guardarReporte(
  tipo: PulsoReportTipo,
  periodoInicio: string,
  periodoFin: string,
  contenido: Record<string, unknown>,
  postura: Record<string, unknown> | null = null,
  contenidoEn: Record<string, unknown> | null = null,
): Promise<PulsoReport | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("pulso_reports")
    .upsert(
      { tipo, periodo_inicio: periodoInicio, periodo_fin: periodoFin, contenido, postura, contenido_en: contenidoEn },
      { onConflict: "tipo,periodo_inicio" },
    )
    .select()
    .single<PulsoReport>();
  if (error || !data) return null;
  return data;
}

/* ---------------------------------------------------------------- */
/* Weekly Outlook — domingo, qué vigilar en la semana que entra       */
/* ---------------------------------------------------------------- */

export async function generarWeeklyOutlook(): Promise<PulsoReport | null> {
  const hoy = new Date();
  const { inicio, fin } = rangoSemanaSiguiente(hoy);
  const datos = await datosMercado(5);
  const anteriores = await piezasAnteriores("weekly_outlook");

  const system = `Escribes el "Weekly Outlook" de Alfia: qué vigilar antes de que arranque la semana. ${REGLA_VERACIDAD} ${REGLA_ANTI_RELLENO}
No hagas predicciones -- el objetivo es preparar el terreno, no proyectar resultados.
Responde ÚNICAMENTE con JSON: {"resumen": string, "marketRegime": string (línea tipo scorecard: tendencia/amplitud/momentum/volatilidad/tasas/dólar), "swing": string, "position": string, "longTerm": string (si no hay nada nuevo, dilo en una línea), "queCambio": string, "fuentesDatos": string (de dónde salen los números usados)}`;
  const userPrompt = `Semana que arranca: ${inicio} a ${fin}.\n${datos}\n\nPiezas anteriores de esta misma serie (para variar apertura/cierre, no repitas el mismo ángulo):\n${anteriores}\n\nEscribe el Weekly Outlook con esta información.`;

  const parsed = await llamarClaudeJson(system, userPrompt);
  if (!parsed?.resumen) return null;
  return guardarReporte("weekly_outlook", inicio, fin, parsed);
}

/* ---------------------------------------------------------------- */
/* Weekly Review — viernes, qué pasó en la semana que cierra          */
/* ---------------------------------------------------------------- */

export async function generarWeeklyReview(): Promise<PulsoReport | null> {
  const hoy = new Date();
  const { inicio, fin } = rangoSemanaAnterior(hoy);
  const datos = await datosMercado(5);
  const anteriores = await piezasAnteriores("weekly_review");

  const system = `Escribes el "Weekly Review" de Alfia: qué ocurrió realmente durante la semana que cierra, más detallado que un reporte diario. ${REGLA_VERACIDAD} ${REGLA_ANTI_RELLENO}
No des predicciones ni recomendaciones de compra/venta.
Responde ÚNICAMENTE con JSON: {"resumen": string, "marketRegime": string, "swing": string, "position": string, "longTerm": string, "queCambio": string (qué cambió esta semana vs. la tendencia previa), "fuentesDatos": string}`;
  const userPrompt = `Semana que cierra: ${inicio} a ${fin}.\n${datos}\n\nPiezas anteriores de esta misma serie:\n${anteriores}\n\nEscribe el Weekly Review con esta información.`;

  const parsed = await llamarClaudeJson(system, userPrompt);
  if (!parsed?.resumen) return null;
  return guardarReporte("weekly_review", inicio, fin, parsed);
}

/* ---------------------------------------------------------------- */
/* Monthly Review — día 1, cambios estructurales del mes que cerró    */
/* ---------------------------------------------------------------- */

export async function generarMonthlyReview(): Promise<PulsoReport | null> {
  const hoy = new Date();
  const { inicio, fin } = rangoMesAnterior(hoy);
  const datos = await datosMercado(21);
  const anteriores = await piezasAnteriores("monthly_review");

  const system = `Escribes el "Monthly Review" de Alfia: cambios estructurales del mes que acaba de cerrar, no un resumen semanal repetido. ${REGLA_VERACIDAD} ${REGLA_ANTI_RELLENO}
Si no hay evidencia de ningún cambio estructural real este mes, dilo en una línea -- no lo fuerces.
Responde ÚNICAMENTE con JSON: {"resumen": string, "marketRegime": string, "rotacionSectorial": string, "temasEstructurales": string, "queCambio": string, "mesSiguiente": string (qué vigilar), "fuentesDatos": string}`;
  const userPrompt = `Mes que cierra: ${inicio} a ${fin}.\n${datos}\n\nPiezas anteriores de esta misma serie:\n${anteriores}\n\nEscribe el Monthly Review con esta información.`;

  const parsed = await llamarClaudeJson(system, userPrompt);
  if (!parsed?.resumen) return null;
  return guardarReporte("monthly_review", inicio, fin, parsed);
}

/* ---------------------------------------------------------------- */
/* Economía semanal — viernes, "Lo más importante de esta semana"    */
/* ---------------------------------------------------------------- */

export async function generarEconomiaSemanal(): Promise<PulsoReport | null> {
  const hoy = new Date();
  const { inicio, fin } = rangoSemanaAnterior(hoy);
  const datos = await datosMercado(5);
  const anteriores = await piezasAnteriores("economia_semanal");

  const system = `Escribes "Lo más importante de esta semana" de Alfia: la nota semanal de economía/mercados, en inglés, tono analítico, directo, sin relleno. ${REGLA_VERACIDAD} ${REGLA_ANTI_RELLENO}
Incluye siempre una sección educativa "Concepto de la semana" (un concepto de economía/mercados distinto al de las piezas anteriores de esta serie) y cierra con un bloque "postura": una pregunta que nazca de la tensión real de los datos de esta semana, con un argumento a favor y uno en contra, ambos defendibles, sin repetir la conclusión del cuerpo.
Responde ÚNICAMENTE con JSON: {"bajada": string, "bullets": string[] (5-6), "panorama": string, "lectura": string (3 preguntas retóricas con análisis), "implicaciones": string, "conceptoTitulo": string, "conceptoTexto": string (150-250 palabras), "ideasClave": string[] (4-5), "fuentesDatos": string, "postura": {"pregunta": string, "aFavor": string, "enContra": string}}`;
  const userPrompt = `Semana que cierra: ${inicio} a ${fin}.\n${datos}\n\nPiezas anteriores de esta misma serie (no repitas el concepto educativo ya usado):\n${anteriores}\n\nEscribe la nota con esta información.`;

  const parsed = await llamarClaudeJson(system, userPrompt);
  if (!parsed?.bajada) return null;
  const postura = (parsed.postura as Record<string, unknown>) ?? null;
  const { postura: _omit, ...contenido } = parsed;
  return guardarReporte("economia_semanal", inicio, fin, contenido, postura);
}

/* ---------------------------------------------------------------- */
/* Lo que se espera esta semana — domingo, proyecciones verificables  */
/* ---------------------------------------------------------------- */

export async function generarLoQueSeEspera(): Promise<PulsoReport | null> {
  const hoy = new Date();
  const { inicio, fin } = rangoSemanaSiguiente(hoy);
  const datos = await datosMercado(5);
  const anteriores = await piezasAnteriores("lo_que_se_espera");

  const system = `Escribes "Lo que se espera esta semana" de Alfia: nota corta y prospectiva, solo proyecciones verificables, nunca vaguedades. ${REGLA_VERACIDAD} ${REGLA_ANTI_RELLENO}
Alfia no tiene calendario económico/earnings confirmado todavía -- en vez de inventar fechas de eventos, usa las proyecciones que SÍ puedas sostener con los datos reales de mercado dados (ej. continuidad de una tendencia ya medida, niveles de volatilidad). Incluye una sección educativa "Concepto de la semana" distinta a las piezas anteriores.
Responde ÚNICAMENTE con JSON: {"bajada": string, "proyecciones": string[] (4-6, cada una con qué se espera y contra qué dato se compara), "conceptoTitulo": string, "conceptoTexto": string, "cierre": string, "fuentesDatos": string}`;
  const userPrompt = `Semana que arranca: ${inicio} a ${fin}.\n${datos}\n\nPiezas anteriores de esta misma serie:\n${anteriores}\n\nEscribe la nota con esta información.`;

  const parsed = await llamarClaudeJson(system, userPrompt);
  if (!parsed?.bajada) return null;
  return guardarReporte("lo_que_se_espera", inicio, fin, parsed);
}

export async function getUltimoPulsoReport(tipo: PulsoReportTipo): Promise<PulsoReport | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("pulso_reports")
    .select("*")
    .eq("tipo", tipo)
    .order("periodo_inicio", { ascending: false })
    .limit(1)
    .maybeSingle<PulsoReport>();
  return data ?? null;
}

/** Archivo histórico (todas las piezas, de cualquier tipo, más
 *  recientes primero) -- para /notas. */
export async function listarPulsoReports(limite = 60): Promise<PulsoReport[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("pulso_reports")
    .select("*")
    .order("periodo_inicio", { ascending: false })
    .limit(limite);
  return (data as PulsoReport[]) ?? [];
}

/**
 * Contenido de un `pulso_reports` en el locale activo. En "es" devuelve
 * `contenido` tal cual. En "en" usa `contenido_en` si ya está cacheado; si no,
 * traduce (con timeout corto) y cachea el resultado para la próxima vez. Si la
 * traducción falla o no llega a tiempo, hace fallback silencioso al español
 * sin cachear el fallo.
 */
export async function getContenidoLocalizado(
  reporte: PulsoReport,
  locale: Locale,
): Promise<PulsoReport["contenido"]> {
  if (locale !== "en") return reporte.contenido;
  if (reporte.contenido_en) return reporte.contenido_en;

  const traducido = await traducirContenidoConTimeout(
    reporte.contenido as Record<string, unknown>,
  );
  if (!traducido) return reporte.contenido;

  const admin = createAdminClient();
  await admin.from("pulso_reports").update({ contenido_en: traducido }).eq("id", reporte.id);

  return traducido as PulsoReport["contenido"];
}

export async function getPulsoReportPorPeriodo(
  tipo: PulsoReportTipo,
  periodoInicio: string,
): Promise<PulsoReport | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("pulso_reports")
    .select("*")
    .eq("tipo", tipo)
    .eq("periodo_inicio", periodoInicio)
    .maybeSingle<PulsoReport>();
  return data ?? null;
}
