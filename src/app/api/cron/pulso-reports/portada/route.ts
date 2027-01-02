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
 * Sube las imágenes de una nota (hechas con scripts/portadas_nota.py) a
 * Supabase Storage: la portada con el título, que queda asociada al reporte,
 * y la tarjeta social que se publica en redes. La portada de "daily" (el régimen
 * diario, sin reporte propio) queda en `daily/<fecha>` y la portada principal la
 * busca ahí por fecha. Aparte de POST
 * /api/cron/pulso-reports para que un fallo aquí no bloquee el contenido.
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
  const socialBase64 = body?.socialBase64 as string | undefined;
  const tipoDb = tipo ? TIPO_DB[tipo] : undefined;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(periodoInicio ?? "") && (tipoDb || tipo === "daily");
  if (!valid || (!imagenBase64 && !socialBase64)) {
    return NextResponse.json({ error: "Faltan campos: tipo, periodoInicio, imagenBase64 o socialBase64." }, { status: 400 });
  }

  const admin = createAdminClient();
  // Idempotente: si ya existe, Supabase regresa un error que ignoramos.
  await admin.storage.createBucket(BUCKET, { public: true });

  async function upload(path: string, base64: string): Promise<string> {
    const buffer = Buffer.from(base64, "base64");
    const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8;
    const file = `${path}.${jpeg ? "jpg" : "png"}`;
    const { error } = await admin.storage.from(BUCKET).upload(file, buffer, { contentType: jpeg ? "image/jpeg" : "image/png", upsert: true });
    if (error) throw new Error(`Error al subir: ${error.message}`);
    // La versión evita que se siga sirviendo de caché la imagen reemplazada.
    return `${admin.storage.from(BUCKET).getPublicUrl(file).data.publicUrl}?v=${Date.now()}`;
  }

  try {
    const coverUrl = imagenBase64 ? await upload(`${tipoDb ?? "daily"}/${periodoInicio}`, imagenBase64) : null;
    const socialUrl = socialBase64 ? await upload(`social/${tipoDb ?? "daily"}/${periodoInicio}`, socialBase64) : null;
    if (coverUrl && tipoDb) {
      const { error } = await admin.from("pulso_reports").update({ cover_url: coverUrl }).eq("tipo", tipoDb).eq("periodo_inicio", periodoInicio!);
      if (error) throw new Error(`Error al asociar: ${error.message}`);
    }
    return NextResponse.json({ ok: true, coverUrl, socialUrl });
  } catch (e) {
    return NextResponse.json({ ok: false, reason: e instanceof Error ? e.message : "error desconocido" }, { status: 500 });
  }
}
