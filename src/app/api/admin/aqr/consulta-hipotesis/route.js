import { NextResponse } from "next/server";
import postgres from "postgres";

/** Endpoint temporal de solo lectura para recuperar el contenido completo
 *  de filas de aqr_hypotheses por id -- usar y borrar. */
export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const ids = (searchParams.get("ids") || "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n));
  if (!ids.length) return NextResponse.json({ error: "Falta ?ids=87,88" }, { status: 400 });

  const db = postgres(process.env.AQR_DATABASE_URL, { ssl: "require", prepare: false });
  const rows = await db`
    SELECT id, codigo, nombre, descripcion, fundamento, universo, horizonte, metrica_exito, riesgos
    FROM aqr_hypotheses
    WHERE id IN ${db(ids)}
    ORDER BY id
  `;
  return NextResponse.json({ rows });
}
