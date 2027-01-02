import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateBriefing, hasSomethingWorthReporting, todaysApertura } from "@/lib/analytics/briefing";
import { computeDailyReport } from "@/lib/analytics/daily-report";
import type { BriefingType } from "@/types/database";

const VALID_TYPES: BriefingType[] = ["apertura", "intradia", "cierre"];

const authorized = (request: NextRequest) =>
  Boolean(process.env.CRON_SECRET) && request.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;

const texts = (x: unknown): x is string[] => Array.isArray(x) && x.length > 0 && x.every((t) => typeof t === "string" && t.trim());

/**
 * Genera un briefing de mercado. El tipo viene por query param
 * (?type=apertura|intradia|cierre) porque los tres se disparan en
 * horarios distintos vía GitHub Actions (ver .github/workflows/cron-
 * briefing.yml) — Vercel Cron en Hobby no soporta 3 horarios/día.
 * "intradia" solo publica si hasSomethingWorthReporting() detecta un
 * movimiento de índice relevante o varias noticias con sentimiento fuerte
 * recientes; los otros dos siempre publican.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const type = request.nextUrl.searchParams.get("type") as BriefingType | null;
  if (!type || !VALID_TYPES.includes(type)) {
    return NextResponse.json(
      { error: `type inválido, debe ser uno de: ${VALID_TYPES.join(", ")}` },
      { status: 400 },
    );
  }

  // ?datos=1: the figures only, for a Claude routine to write the text (no API calls).
  if (request.nextUrl.searchParams.get("datos")) {
    const [report, apertura, worthReporting] = await Promise.all([computeDailyReport(), todaysApertura(), hasSomethingWorthReporting()]);
    return NextResponse.json({ type, worthReporting, report, apertura });
  }

  if (type === "intradia") {
    const worthIt = await hasSomethingWorthReporting();
    if (!worthIt) {
      return NextResponse.json({ published: false, reason: "nada relevante detectado" });
    }
  }

  const briefing = await generateBriefing(type);
  if (!briefing) {
    return NextResponse.json(
      { published: false, reason: "ANTHROPIC_API_KEY no configurada o Claude no respondió." },
    );
  }

  const admin = createAdminClient();
  const { error } = await admin.from("market_briefings").insert({
    type,
    title: briefing.title,
    content: briefing.content,
    refers_to: briefing.refersTo,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ published: true, type, title: briefing.title });
}

/** Publishes a briefing written elsewhere: { type, title, content: string[] }. */
export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const type = body?.type as BriefingType;
  if (!VALID_TYPES.includes(type) || typeof body?.title !== "string" || !body.title.trim() || !texts(body.content)) {
    return NextResponse.json({ error: "Faltan type, title o content (lista de textos)." }, { status: 400 });
  }
  const refersTo = type === "cierre" ? ((await todaysApertura())?.id ?? null) : null;
  const { error } = await createAdminClient().from("market_briefings").insert({ type, title: body.title, content: body.content, refers_to: refersTo });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ published: true, type, title: body.title });
}
