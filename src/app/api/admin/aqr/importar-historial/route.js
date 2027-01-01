import { NextResponse } from "next/server";
import postgres from "postgres";

/* Importación única del historial real de AQR desde jesus-site hacia
   las tablas aqr_* de Alfia. Trae el export completo vía HTTP (mismo
   AQR_CONTROL_SECRET, sin credenciales de Neon) e inserta preservando
   IDs y relaciones, en orden seguro (padres antes que hijos). */

const JSONB_COLS = {
  aqr_experiments: ["config"],
  aqr_backtest_results: ["metricas"],
  aqr_model_versions: ["hiperparametros", "metricas_oos", "columnas_modelo"],
  aqr_policy_evaluations: ["parametros", "criterios_cumplidos", "criterios_incumplidos"],
  aqr_observacion_pesos: ["pesos"],
  aqr_paper_weight_snapshots: ["pesos"],
  aqr_model_predictions: ["features"],
  aqr_backtest_series: ["series"],
  aqr_intentos: ["variables_previas"],
};

// Columnas jsonb que son NOT NULL en el esquema: si el dato de origen
// trae null, hay que sustituirlo por el default correspondiente.
const JSONB_DEFAULT_ARRAY = new Set([
  "criterios_cumplidos",
  "criterios_incumplidos",
]);
const JSONB_NULLABLE = new Set(["columnas_modelo"]);

const ORDEN_TABLAS = [
  ["research_sessions", "aqr_research_sessions"],
  ["research_sources", "aqr_research_sources"],
  ["hypotheses", "aqr_hypotheses"],
  ["experiments", "aqr_experiments"],
  ["backtest_results", "aqr_backtest_results"],
  ["research_decisions", "aqr_research_decisions"],
  ["compute_jobs", "aqr_compute_jobs"],
  ["learning_records", "aqr_learning_records"],
  ["datasets", "aqr_datasets"],
  ["features", "aqr_features"],
  ["model_versions", "aqr_model_versions"],
  ["training_runs", "aqr_training_runs"],
  ["policy_evaluations", "aqr_policy_evaluations"],
  ["oos_confirmations", "aqr_oos_confirmations"],
  ["observaciones", "aqr_observaciones"],
  ["observacion_pesos", "aqr_observacion_pesos"],
  ["paper_deployments", "aqr_paper_deployments"],
  ["paper_weight_snapshots", "aqr_paper_weight_snapshots"],
  ["paper_positions", "aqr_paper_positions"],
  ["model_predictions", "aqr_model_predictions"],
  ["backtest_series", "aqr_backtest_series"],
  ["intentos", "aqr_intentos"],
];

const TABLAS_CON_SERIAL_ID = new Set(
  ORDEN_TABLAS.map(([, t]) => t).filter(
    (t) => t !== "aqr_observacion_pesos" && t !== "aqr_backtest_series"
  )
);

async function insertarFila(sql, tabla, fila) {
  const jsonbCols = JSONB_COLS[tabla] || [];
  const cols = Object.keys(fila);
  const colList = cols.map((c) => `"${c}"`).join(", ");
  const placeholders = cols
    .map((c, i) => `$${i + 1}${jsonbCols.includes(c) ? "::jsonb" : ""}`)
    .join(", ");
  const values = cols.map((c) => {
    const v = fila[c];
    if (jsonbCols.includes(c)) {
      if (v === null || v === undefined) {
        if (JSONB_NULLABLE.has(c)) return null;
        return JSONB_DEFAULT_ARRAY.has(c) ? "[]" : "{}";
      }
      // jesus-site puede devolver una columna jsonb ya como texto JSON
      // (mismo problema de prepare:false/PgBouncer documentado en
      // lib/aqr/db.js) en vez de objeto ya parseado -- si se le aplica
      // JSON.stringify() otra vez, el resultado queda doble-codificado
      // (un string dentro del jsonb, no el objeto). Si ya es string, se
      // usa tal cual -- ninguna de estas columnas es un string real.
      return typeof v === "string" ? v : JSON.stringify(v);
    }
    return v;
  });
  await sql.unsafe(
    `insert into public.${tabla} (${colList}) values (${placeholders}) on conflict do nothing`,
    values
  );
}

function autorizado(request) {
  const secret = request.headers.get("x-admin-secret");
  const expected = process.env.AQR_CONTROL_SECRET;
  return Boolean(expected) && secret === expected;
}

export const maxDuration = 290;

export async function POST(request) {
  if (!autorizado(request)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const url = process.env.AQR_DATABASE_URL;
  if (!url) {
    return NextResponse.json({ error: "Falta AQR_DATABASE_URL." }, { status: 500 });
  }

  const origenRes = await fetch("https://jgonzalez.app/api/aqr/export", {
    headers: { "x-admin-secret": process.env.AQR_CONTROL_SECRET },
    cache: "no-store",
  });
  if (!origenRes.ok) {
    return NextResponse.json(
      { error: `Export de origen falló: HTTP ${origenRes.status}` },
      { status: 502 }
    );
  }
  const datos = await origenRes.json();

  const sql = postgres(url, { ssl: "require" });
  const resumen = {};
  try {
    for (const [claveOrigen, tabla] of ORDEN_TABLAS) {
      const filas = datos[claveOrigen] || [];
      let insertadas = 0;
      for (const fila of filas) {
        await insertarFila(sql, tabla, fila);
        insertadas += 1;
      }
      resumen[tabla] = insertadas;
    }

    for (const tabla of TABLAS_CON_SERIAL_ID) {
      await sql.unsafe(
        `select setval(pg_get_serial_sequence('public.${tabla}', 'id'), coalesce((select max(id) from public.${tabla}), 1), true)`
      );
    }

    return NextResponse.json({ ok: true, resumen });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || String(err), resumenParcial: resumen },
      { status: 500 }
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}
