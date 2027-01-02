import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateDeepReport, recentHeadlines } from "@/lib/analytics/deep-report";
import { computeDailyReport } from "@/lib/analytics/daily-report";

const authorized = (request: NextRequest) =>
  Boolean(process.env.CRON_SECRET) && request.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;

const texts = (x: unknown): x is string[] => Array.isArray(x) && x.length > 0 && x.every((t) => typeof t === "string" && t.trim());

/**
 * Genera el reporte diario detallado (formato largo, ver deep-report.ts),
 * una vez al día después del cierre de mercado. Se guarda con
 * report_date = hoy, sobreescribiendo si ya existía (útil para pruebas
 * manuales sin duplicar filas).
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  // ?datos=1: the figures only, for a Claude routine to write the report (no API calls).
  if (request.nextUrl.searchParams.get("datos")) {
    const [report, headlines] = await Promise.all([computeDailyReport(), recentHeadlines()]);
    return NextResponse.json({ report, headlines });
  }

  const result = await generateDeepReport();
  if ("error" in result) {
    return NextResponse.json({ published: false, reason: result.error });
  }

  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await admin
    .from("daily_deep_reports")
    .upsert({ report_date: today, content: result.content }, { onConflict: "report_date" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ published: true, date: today, hook: result.content.hook });
}

const LISTS = ["highlights", "themes", "swingTake", "longTermTake", "keyIdeas"] as const;

/** Publishes a report written elsewhere: { content: DeepReportContent }. */
export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const content = (await request.json().catch(() => null))?.content;
  const complete =
    content &&
    ["hook", "sectorTake", "conclusion"].every((k) => typeof content[k] === "string" && content[k].trim()) &&
    LISTS.every((k) => texts(content[k])) &&
    Array.isArray(content.calendar) &&
    Array.isArray(content.lectura) &&
    content.lectura.every((q: { question?: unknown; answer?: unknown }) => typeof q?.question === "string" && typeof q?.answer === "string");
  if (!complete) return NextResponse.json({ error: "Contenido incompleto." }, { status: 400 });

  const today = new Date().toISOString().slice(0, 10);
  const { error } = await createAdminClient().from("daily_deep_reports").upsert({ report_date: today, content }, { onConflict: "report_date" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ published: true, date: today, hook: content.hook });
}
