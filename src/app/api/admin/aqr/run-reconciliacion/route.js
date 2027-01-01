import { NextResponse } from "next/server";
import { reconciliarJobsHuerfanos } from "@/lib/aqr/engine/ciclo";

/** Endpoint temporal: corre reconciliarJobsHuerfanos() una vez fuera de
 *  ciclo, para cerrar ya las filas obsoletas detectadas -- usar y borrar. */
export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const resultado = await reconciliarJobsHuerfanos();
  return NextResponse.json({ ok: true, resultado });
}
