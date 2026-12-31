import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { listExperimentsConResultados } from "@/lib/aqr/db";

type ExperimentoConResultados = {
  id: number;
  hypothesis_id: number;
  hipotesis_codigo: string;
  hipotesis_nombre: string;
  config: { universo?: string[]; series_macro?: string[] } | null;
  created_at: string;
  resultados: { clasificacion: string | null; clasificacion_razon: string | null; metricas: unknown }[];
};

/**
 * Sincroniza (solo lectura) el resumen de experimentos del motor AQR
 * — ya corre dentro de Alfia — hacia la tabla de la Research Library.
 * Mismo cálculo que antes exponía /api/aqr/control?resumenExperimentos=1
 * en jesus-site, ahora en proceso en vez de por HTTP.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  let experimentos: ExperimentoConResultados[];
  try {
    experimentos = (await listExperimentsConResultados(200)) as ExperimentoConResultados[];
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 502 },
    );
  }

  const admin = createAdminClient();
  const rows = experimentos.map((e) => {
    const ultimo = e.resultados?.[0] ?? null;
    return {
      source: "aqr" as const,
      external_id: String(e.id),
      codigo: e.hipotesis_codigo,
      nombre: e.hipotesis_nombre,
      clasificacion: ultimo?.clasificacion ?? null,
      clasificacion_razon: ultimo?.clasificacion_razon ?? null,
      universo: e.config?.universo ?? null,
      n_universo: Array.isArray(e.config?.universo) ? e.config!.universo!.length : null,
      series_macro: e.config?.series_macro ?? null,
      metricas: ultimo?.metricas ?? null,
      creado_el: e.created_at,
      synced_at: new Date().toISOString(),
    };
  });

  const { error, count } = await admin
    .from("research_experiments")
    .upsert(rows, { onConflict: "source,external_id", count: "exact" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ synced: count ?? rows.length });
}

