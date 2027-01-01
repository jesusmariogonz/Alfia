import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PulsoReportTipo } from "@/types/database";

const TIPO_DB: Record<string, PulsoReportTipo> = {
  "weekly-outlook": "weekly_outlook",
  "weekly-review": "weekly_review",
  "monthly-review": "monthly_review",
  "economia-semanal": "economia_semanal",
  "lo-que-se-espera": "lo_que_se_espera",
};

const BUCKET = "portadas";

/**
 * Sube la portada (generada con OpenAI por la sesión de Claude Code
 * Remote que escribió la pieza -- ver prompts de los triggers de Pulso
 * de Mercado) a Supabase Storage y la asocia al reporte. Separado de
 * POST /api/cron/pulso-reports porque la portada puede fallar (sin
 * crédito, rate limit) sin que eso bloquee la publicación del contenido.
 */
export async function POST(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const tipo = body?.tipo as string | undefined;
  const periodoInicio = body?.periodoInicio as string | undefined;
  const imagenBase64 = body?.imagenBase64 as string | undefined;
  if (!tipo || !TIPO_DB[tipo] || !periodoInicio || !imagenBase64) {
    return NextResponse.json(
      { error: "Faltan campos: tipo, periodoInicio, imagenBase64." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const buffer = Buffer.from(imagenBase64, "base64");
  const path = `${TIPO_DB[tipo]}/${periodoInicio}.png`;

  // Idempotente: si ya existe, Supabase regresa un error que ignoramos.
  await admin.storage.createBucket(BUCKET, { public: true });

  const { error: uploadError } = await admin.storage
    .from(BUCKET)
    .upload(path, buffer, { contentType: "image/png", upsert: true });
  if (uploadError) {
    return NextResponse.json({ ok: false, reason: `Error al subir: ${uploadError.message}` }, { status: 500 });
  }

  const { data: pub } = admin.storage.from(BUCKET).getPublicUrl(path);
  const coverUrl = pub?.publicUrl;
  if (!coverUrl) {
    return NextResponse.json({ ok: false, reason: "No se pudo obtener la URL pública." }, { status: 500 });
  }

  const { error: updateError } = await admin
    .from("pulso_reports")
    .update({ cover_url: coverUrl })
    .eq("tipo", TIPO_DB[tipo])
    .eq("periodo_inicio", periodoInicio);
  if (updateError) {
    return NextResponse.json({ ok: false, reason: `Error al asociar: ${updateError.message}` }, { status: 500 });
  }

  return NextResponse.json({ ok: true, coverUrl });
}
