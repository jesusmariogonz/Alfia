import { NextRequest, NextResponse } from "next/server";
import { liberarPublicacion, reclamarPublicacion } from "@/lib/aqr/db";
import { publicarEnFacebook, publicarEnLinkedIn, VARIABLES_REDES } from "@/lib/social/publicar";

/**
 * POST { imagen, caption, edicion } con Authorization: Bearer <CRON_SECRET>.
 * Publica en Facebook y LinkedIn, una sola vez por edición y canal.
 * 503 "sin_credenciales" significa que no se intentó nada.
 */
export async function POST(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const imagen = String(body?.imagen ?? "");
  const caption = String(body?.caption ?? "").trim();
  const edicion = String(body?.edicion ?? "").trim();
  if (!imagen.startsWith("https://") || !caption || !edicion) {
    return NextResponse.json({ error: "Faltan imagen (https), caption o edicion." }, { status: 400 });
  }

  const faltan = VARIABLES_REDES.filter((v) => !process.env[v]);
  if (faltan.length) {
    return NextResponse.json({ error: "sin_credenciales", faltan }, { status: 503 });
  }

  const enviados: string[] = [];
  const omitidos: string[] = [];
  const errores: Record<string, string> = {};
  const canales = { facebook: publicarEnFacebook, linkedin: publicarEnLinkedIn };

  for (const [canal, publicar] of Object.entries(canales)) {
    try {
      // Sin poder anotar la publicación no se envía: es mejor que duplicarla.
      if (!(await reclamarPublicacion(edicion, canal))) {
        omitidos.push(canal);
        continue;
      }
      try {
        await publicar(caption, imagen);
        enviados.push(canal);
      } catch (err) {
        await liberarPublicacion(edicion, canal);
        throw err;
      }
    } catch (err) {
      errores[canal] = err instanceof Error ? err.message : String(err);
      console.error(`cron/social (${canal}):`, errores[canal]);
    }
  }

  return NextResponse.json({
    ok: true,
    edicion,
    canales_enviados: enviados,
    canales_omitidos_por_duplicado: omitidos,
    errores,
  });
}
