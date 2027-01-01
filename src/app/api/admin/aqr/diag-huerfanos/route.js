import { NextResponse } from "next/server";
import postgres from "postgres";

/** Endpoint temporal de diagnóstico de jobs huérfanos -- usar y borrar. */
export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const codigos = (searchParams.get("codigos") || "").split(",").filter(Boolean);
  const db = postgres(process.env.AQR_DATABASE_URL, { ssl: "require", prepare: false });
  const rows = await db`
    SELECT h.codigo, h.estado AS hipotesis_estado, e.id AS experiment_id, e.estado AS experimento_estado,
           cj.id AS job_interno_id, cj.estado AS job_estado, cj.proveedor, cj.job_id_proveedor,
           cj.created_at AS job_creado, cj.duracion_ms, cj.error
    FROM aqr_hypotheses h
    JOIN aqr_experiments e ON e.hypothesis_id = h.id
    LEFT JOIN aqr_compute_jobs cj ON cj.experiment_id = e.id
    WHERE h.codigo = ANY(${codigos})
    ORDER BY h.codigo, cj.created_at DESC
  `;
  const huerfanos = await db`
    SELECT cj.id AS job_interno_id, cj.job_id_proveedor, cj.experiment_id,
           e.hypothesis_id, h.codigo AS hipotesis_codigo, h.estado AS hipotesis_estado
    FROM aqr_compute_jobs cj
    JOIN aqr_experiments e ON e.id = cj.experiment_id
    JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
    WHERE cj.estado = 'CORRIENDO' AND cj.proveedor != 'mock' AND cj.job_id_proveedor IS NOT NULL
    ORDER BY cj.created_at ASC
  `;
  return NextResponse.json({ ok: true, rows, huerfanos_detectados: huerfanos });
}
