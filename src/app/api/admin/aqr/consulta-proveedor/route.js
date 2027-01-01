import { NextResponse } from "next/server";
import postgres from "postgres";

/** Endpoint temporal de diagnóstico: proveedor real usado en los backtests
 *  de hipótesis específicas -- usar y borrar. */
export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const codigos = (searchParams.get("codigos") || "").split(",").filter(Boolean);
  const db = postgres(process.env.AQR_DATABASE_URL, { ssl: "require", prepare: false });
  const rows = await db`
    SELECT h.codigo, h.nombre, e.id AS experiment_id, e.created_at AS experimento_creado,
           b.proveedor, b.veredicto, b.clasificacion, b.metricas, b.created_at AS resultado_creado
    FROM aqr_hypotheses h
    JOIN aqr_experiments e ON e.hypothesis_id = h.id
    LEFT JOIN aqr_backtest_results b ON b.experiment_id = e.id
    WHERE h.codigo = ANY(${codigos})
    ORDER BY h.codigo, e.created_at DESC
  `;
  return NextResponse.json({ ok: true, rows });
}
