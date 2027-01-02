import "server-only";
import { en } from "@/lib/i18n/aqr-en";
import { UNIVERSE } from "@/lib/market-data/universe";
import type { Candle } from "@/lib/market-data/types";
import { fetchDailyCandlesRange } from "@/lib/mercados/finnhub";
import { calcularMedidor } from "@/lib/analytics/risk-meter";
import { computeDailyReport } from "@/lib/analytics/daily-report";
import { computeRiskMetrics } from "@/lib/analytics/metrics";
import { computeAlfiaScore } from "@/lib/analytics/score";
import { getUltimoMarketRegimeReport, getMarketRegimeLocalizado } from "@/lib/analytics/market-regime";
import { getUltimoPulsoReport, getContenidoLocalizado } from "@/lib/analytics/pulso-reports";
import { formatProximaCorrida, proximaCorrida, type PulsoTipoSchedule } from "@/lib/analytics/pulso-schedule";
import { encontrarNotaParaEvento } from "@/lib/analytics/nota-matching";
import { translate } from "@/i18n/dictionaries";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { EventoCalendario, NewsItem, PulsoReport, PulsoReportTipo, PulsoWeeklyContenido } from "@/types/database";

/** Everything the home board draws, in English and already trimmed for the client. */
export type Asset = { s: string; n: string; g: "Stocks" | "ETFs" | "Crypto"; c: number[]; score?: number; sharpe?: number };
export type Index = { s: string; c: number[] };
export type Arrow = { name: string; symbol: string; note: string };
export type PulseCard = { kind: string; when: string; title: string; date: string; next: string; href: string; img: string };
export type CalendarItem = { date: string; time: string; text: string; kind: "data" | "mexico" | "earnings"; href?: string };
export type News = { t: string; src: string; ago: string; m: string; h: string };

export type BoardData = {
  dates: string[];
  assets: Asset[];
  indices: Index[];
  risk: {
    score: number;
    components: { key: string; title: string; detail: string; weight: number; score: number }[];
    history: { date: string; score: number }[];
  } | null;
  sentiment: { score: number; label: string; summary: string } | null;
  regime: { date: string; mattered: string[]; arrows: Arrow[]; horizons: { name: string; span: string; text: string; href: string }[] } | null;
  summary: string[];
  featured: { symbol: string; detail: string[] } | null;
  pulse: PulseCard[];
  calendar: CalendarItem[];
  news: News[];
  story: { summary: string; changed: string; next: string; start: string; end: string } | null;
};

/** One year of charts plus the 90 days the time slider can go back. */
const HISTORY = 345;

const INDICES: [string, string][] = [
  ["S&P 500", "^GSPC"],
  ["Nasdaq Composite", "^IXIC"],
  ["Dow Jones", "^DJI"],
  ["Russell 2000", "^RUT"],
  ["VIX", "^VIX"],
  ["S&P/BMV IPC", "^MXX"],
  ["USD/MXN", "MXN=X"],
  ["US 10Y", "^TNX"],
  ["WTI", "CL=F"],
];

const COMPONENT_TITLES: Record<string, string> = {
  implicita: "Expected volatility",
  realizada: "Recent volatility",
  drawdown: "Drop from the 1-year high",
  correlacion: "Assets moving together",
  cola: "Bad-day size",
  estres: "Stress signals",
};

const ARROWS: [string, string][] = [
  ["usd", "USD"],
  ["rates", "Rates"],
  ["trend", "Trend"],
  ["breadth", "Breadth"],
  ["momentum", "Momentum"],
  ["volatility", "Volatility"],
];

const CARDS: { tipo: PulsoTipoSchedule; kind: string; when: string; href: string }[] = [
  { tipo: "market_regime", kind: "Daily", when: "Mon–Fri · 7:24", href: "/#what-mattered" },
  { tipo: "weekly_review", kind: "Weekly Review", when: "Fridays · 16:00", href: "/weekly-review" },
  { tipo: "weekly_outlook", kind: "Weekly Outlook", when: "Sundays · 12:00", href: "/weekly-outlook" },
  { tipo: "monthly_review", kind: "Monthly Review", when: "1st of the month · 7:00", href: "/monthly-review" },
  { tipo: "economia_semanal", kind: "Weekly Economy", when: "Fridays · 13:45", href: "/economia-semanal" },
  { tipo: "lo_que_se_espera", kind: "What to Expect", when: "Sundays · 18:00", href: "/lo-que-se-espera" },
];

const round = (x: number) => Number(x.toPrecision(6));
const paragraphs = (text: string | undefined) => (text ?? "").split(/\n+/).map((p) => p.trim()).filter(Boolean);
const day = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** A failing source hides its section; it never takes the page down. */
async function safe<T>(label: string, work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (e) {
    console.error("pulse board:", label, e instanceof Error ? e.message : e);
    return null;
  }
}

async function candles(symbol: string): Promise<Candle[] | null> {
  return (await fetchDailyCandlesRange(symbol, "2y")) as Candle[] | null;
}

/** One close per calendar date: the last one on or before it. */
function align(dates: string[], series: Candle[]): number[] {
  let k = 0;
  let last = series[0].close;
  return dates.map((d) => {
    while (k < series.length && series[k].date <= d) last = series[k++].close;
    return round(last);
  });
}

async function prices() {
  const [universe, indices] = await Promise.all([
    Promise.all(UNIVERSE.map(async (a) => ({ a, v: await candles(a.assetClass === "cripto" ? `${a.symbol}-USD` : a.symbol) }))),
    Promise.all(INDICES.map(async ([name, symbol]) => ({ name, v: await candles(symbol) }))),
  ]);
  const spy = universe.find((x) => x.a.symbol === "SPY")?.v;
  if (!spy) return { dates: [], assets: [], indices: [] };
  const dates = spy.slice(-HISTORY).map((c) => c.date);

  const assets: Asset[] = universe.flatMap(({ a, v }) => {
    if (!v || v.length < 2) return [];
    const metrics = computeRiskMetrics(v);
    return [{
      s: a.symbol,
      n: a.name,
      g: a.assetClass === "accion" ? "Stocks" : a.assetClass === "etf" ? "ETFs" : "Crypto",
      c: align(dates, v),
      score: computeAlfiaScore(metrics),
      sharpe: Math.round(metrics.sharpeRatio * 100) / 100,
    }];
  });
  return { dates, assets, indices: indices.flatMap(({ name, v }) => (v && v.length > 1 ? [{ s: name, c: align(dates, v) }] : [])) };
}

async function risk(): Promise<BoardData["risk"]> {
  const r = await calcularMedidor({ dias: 90, locale: "en" });
  if (!r.ok) return null;
  return {
    score: r.score,
    components: Object.entries(r.componentes).flatMap(([key, c]) =>
      c ? [{ key, title: COMPONENT_TITLES[key] ?? key, detail: c.detalle, weight: c.peso, score: c.score }] : [],
    ),
    history: r.historial.map((h) => ({ date: h.fecha, score: h.score })),
  };
}

async function regime(): Promise<BoardData["regime"]> {
  const report = await getUltimoMarketRegimeReport();
  if (!report) return null;
  const text = await getMarketRegimeLocalizado(report, "en");
  const notes = report.contenido_en?.scorecard_notas;
  return {
    date: report.report_date,
    mattered: paragraphs(text.que_importo_hoy),
    arrows: ARROWS.flatMap(([key, name]) => {
      const dim = report.scorecard[key as keyof typeof report.scorecard];
      return dim ? [{ name, symbol: dim.simbolo, note: notes?.[key as keyof typeof notes] ?? en(dim.nota) }] : [];
    }),
    horizons: [
      { name: "Swing", span: "Days → weeks", text: text.swing, href: "/swing" },
      { name: "Position", span: "Weeks → months", text: text.position, href: "/position" },
      { name: "Long Term", span: "Months → years", text: text.long_term, href: "/long-term" },
    ],
  };
}

async function latestReports() {
  const types: PulsoReportTipo[] = ["weekly_review", "weekly_outlook", "monthly_review", "economia_semanal", "lo_que_se_espera"];
  const rows = await Promise.all(
    types.map(async (type) => {
      const report = await getUltimoPulsoReport(type);
      if (!report) return [type, null] as const;
      const content = (await getContenidoLocalizado(report, "en")) as Record<string, unknown>;
      return [type, { report, content }] as const;
    }),
  );
  return Object.fromEntries(rows) as Partial<Record<PulsoReportTipo, { report: PulsoReport; content: Record<string, unknown> } | null>>;
}

/** The daily regime has no report row to hold a cover, so it is looked up in Storage by date. */
async function dailyCover(date: string): Promise<string> {
  const admin = createAdminClient();
  const { data } = await admin.storage.from("portadas").list("daily", { search: date });
  const file = data?.find((f) => f.name.startsWith(date));
  return file ? admin.storage.from("portadas").getPublicUrl(`daily/${file.name}`).data.publicUrl : "/covers/daily.jpg";
}

async function pulseCards(reports: Awaited<ReturnType<typeof latestReports>>, regimeData: BoardData["regime"]): Promise<PulseCard[]> {
  const cards = await Promise.all(
    CARDS.map(async ({ tipo, kind, when, href }): Promise<PulseCard | null> => {
      const next = formatProximaCorrida(proximaCorrida(tipo), "en");
      if (tipo === "market_regime") {
        if (!regimeData) return null;
        const img = (await safe("daily cover", () => dailyCover(regimeData.date))) ?? "/covers/daily.jpg";
        return { kind, when, href, next, img, date: day(regimeData.date), title: regimeData.mattered[0] ?? "" };
      }
      const latest = reports[tipo];
      if (!latest) return null;
      const title = (tipo === "lo_que_se_espera" ? latest.content.bajada : latest.content.resumen) ?? latest.content.bajada ?? "";
      return { kind, when, href, next, img: latest.report.cover_url ?? "/covers/story.jpg", date: day(latest.report.periodo_inicio), title: String(title) };
    }),
  );
  return cards.flatMap((c) => (c ? [{ ...c, title: c.title.length > 140 ? `${c.title.slice(0, 137).trimEnd()}…` : c.title }] : []));
}

async function calendar(content: PulsoWeeklyContenido | undefined): Promise<CalendarItem[]> {
  if (!content) return [];
  const list = (rows: EventoCalendario[] | string | undefined, earnings: boolean) =>
    (Array.isArray(rows) ? rows : []).map((row) => ({ row, earnings }));
  const rows = [...list(content.calendarioEconomico, false), ...list(content.calendarioResultados, true)];
  const items = await Promise.all(
    rows.map(async ({ row, earnings }): Promise<CalendarItem> => {
      const note = await safe("event note", () => encontrarNotaParaEvento(row.fecha, row.claveBusqueda));
      const kind = earnings ? "earnings" : /mexico|banxico|inegi/i.test(row.evento) ? "mexico" : "data";
      return { date: row.fecha, time: row.hora ?? "", text: row.evento, kind, href: note?.href };
    }),
  );
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

const MOOD: Record<NewsItem["sentiment"], string> = { positivo: "Positive", negativo: "Negative", neutral: "Neutral" };

/** Worked out on the server so the browser renders the same text. */
function ago(iso: string): string {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "minutes ago";
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

async function news(limit: number): Promise<News[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("news_items").select("*").order("published_at", { ascending: false }).limit(limit).returns<NewsItem[]>();
  return (data ?? []).map((n) => ({ t: n.title.replace(/ - Reuters$/, ""), src: n.source, ago: ago(n.published_at), m: MOOD[n.sentiment], h: n.url }));
}

export async function getBoardData({ newsLimit }: { newsLimit: number }): Promise<BoardData> {
  const [market, riskData, daily, regimeData, reports, headlines] = await Promise.all([
    safe("prices", prices),
    safe("risk", risk),
    safe("daily report", () => computeDailyReport("en")),
    safe("regime", regime),
    safe("reports", latestReports),
    safe("news", () => news(newsLimit)),
  ]);
  const review = reports?.weekly_review;
  const outlook = reports?.weekly_outlook?.content as PulsoWeeklyContenido | undefined;

  return {
    dates: market?.dates ?? [],
    assets: market?.assets ?? [],
    indices: market?.indices ?? [],
    risk: riskData,
    sentiment: daily?.sentiment
      ? { score: daily.sentiment.score, label: translate("en", `sentimentLabel.${daily.sentiment.label}`), summary: daily.sentiment.summary }
      : null,
    regime: regimeData,
    summary: daily?.narrative ?? [],
    featured: daily?.featured ? { symbol: daily.featured.symbol, detail: daily.featured.detail } : null,
    pulse: (await safe("pulse cards", () => pulseCards(reports ?? {}, regimeData))) ?? [],
    calendar: (await safe("calendar", () => calendar(outlook))) ?? [],
    news: headlines ?? [],
    story: review
      ? {
          summary: String(review.content.resumen ?? ""),
          changed: String(review.content.queCambio ?? ""),
          next: String(review.content.swing ?? ""),
          start: review.report.periodo_inicio,
          end: review.report.periodo_fin,
        }
      : null,
  };
}
