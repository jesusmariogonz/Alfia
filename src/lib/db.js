/* Registro de llamadas a Claude (costo/latencia/éxito) — portado de
   jesus-site (lib/db.js, solo esta pieza: el resto de ese archivo es
   de contenido del blog, sin relación con AQR). Reusa la misma
   conexión Postgres que lib/aqr/db.js (AQR_DATABASE_URL). */

import postgres from "postgres";

let _sql = null;

function sql() {
  if (!_sql) {
    const url = process.env.AQR_DATABASE_URL;
    if (!url) {
      throw new Error("Falta AQR_DATABASE_URL en las variables de entorno.");
    }
    // prepare: false -- ver lib/aqr/db.js (mismo pooler, mismo gotcha).
    _sql = postgres(url, { ssl: "require", prepare: false });
  }
  return _sql;
}

export async function ensureLlmSchema() {}

export async function registrarLlmLlamada(r) {
  const db = sql();
  await db`
    INSERT INTO llm_llamadas
      (task_id, tipo_tarea, modelo, tier, tokens_entrada, tokens_salida, costo_usd,
       latencia_ms, exito, http_status, escalada_desde, razon_escalacion, razon_routing)
    VALUES
      (${r.taskId}, ${r.tipoTarea}, ${r.modelo}, ${r.tier}, ${r.tokensEntrada}, ${r.tokensSalida},
       ${r.costoUsd}, ${r.latenciaMs}, ${r.exito}, ${r.httpStatus ?? null},
       ${r.escaladaDesde ?? null}, ${r.razonEscalacion ?? null}, ${r.razonRouting ?? null})
  `;
}
