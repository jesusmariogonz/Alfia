import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAqrResumenExperimentos } from "@/lib/aqr/remote";

/**
 * Sincroniza (solo lectura) el resumen de experimentos del motor AQR
 * (jgonzalez.app) hacia la Research Library de Alfia. No dispara ni
 * modifica nada del lado de AQR — es un espejo, no una conexión en vivo.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  let experimentos;
  try {
    experimentos = await getAqrResumenExperimentos();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 502 },
    );
  }

  const admin = createAdminClient();
  const rows = experimentos.map((e) => ({
    source: "aqr" as const,
    external_id: String(e.experimentoId),
    codigo: e.codigo,
    nombre: e.nombre,
    clasificacion: e.clasificacion,
    clasificacion_razon: e.clasificacionRazon,
    universo: e.universo,
    n_universo: e.nUniverso,
    series_macro: e.seriesMacro,
    metricas: e.metricas,
    creado_el: e.creadoEl,
    synced_at: new Date().toISOString(),
  }));

  const { error, count } = await admin
    .from("research_experiments")
    .upsert(rows, { onConflict: "source,external_id", count: "exact" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ synced: count ?? rows.length });
}
