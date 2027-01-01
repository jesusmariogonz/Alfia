import { NextResponse } from "next/server";
import postgres from "postgres";

/** Repara una sola vez aqr_experiments.config para experimentos creados
 *  antes del fix de doble-codificación jsonb (commit a00e78a). A diferencia
 *  de aqr_control_settings, config solo se escribe una vez en el INSERT
 *  (nunca se actualiza), así que basta un JSON.parse para recuperar el
 *  objeto real -- no hay corrupción acumulada por merges. */
export async function POST(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const codigo = searchParams.get("codigo");
  if (!codigo) return NextResponse.json({ error: "Falta ?codigo=AQR-XXX" }, { status: 400 });

  const db = postgres(process.env.AQR_DATABASE_URL, { ssl: "require", prepare: false });

  const rows = await db`
    SELECT e.id AS experiment_id, e.config, jsonb_typeof(e.config) AS tipo
    FROM aqr_experiments e
    JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
    WHERE h.codigo = ${codigo}
  `;
  if (!rows[0]) return NextResponse.json({ error: `No se encontró experimento para ${codigo}.` }, { status: 404 });

  const { experiment_id, config, tipo } = rows[0];
  if (tipo !== "string") {
    return NextResponse.json({ ok: true, yaEstabaBien: true, experiment_id, tipo });
  }

  let reparado;
  try {
    reparado = JSON.parse(config);
  } catch (err) {
    return NextResponse.json({ error: "No se pudo JSON.parse el config.", detalle: String(err) }, { status: 500 });
  }
  if (!reparado || typeof reparado !== "object" || !reparado.universo) {
    return NextResponse.json({ error: "El resultado no tiene forma de config válido.", reparado }, { status: 500 });
  }

  await db`UPDATE aqr_experiments SET config = ${db.json(reparado)} WHERE id = ${experiment_id}`;

  return NextResponse.json({ ok: true, experiment_id, configReparado: reparado });
}
