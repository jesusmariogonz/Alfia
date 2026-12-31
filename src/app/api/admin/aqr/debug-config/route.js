import { NextResponse } from "next/server";
import { obtenerExperimentoCompletoPorId } from "@/lib/aqr/db";
import postgres from "postgres";

export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const id = Number(request.nextUrl.searchParams.get("id"));
  const experimento = await obtenerExperimentoCompletoPorId(id);
  if (!experimento) return NextResponse.json({ error: "No encontrado." }, { status: 404 });

  const db = postgres(process.env.AQR_DATABASE_URL, { ssl: "require" });
  const tipoReal = await db`SELECT pg_typeof(config)::text AS tipo FROM aqr_experiments WHERE id = ${id}`;

  return NextResponse.json({
    tipoConfig: typeof experimento.config,
    tipoColumnaPg: tipoReal[0]?.tipo,
    esArray: Array.isArray(experimento.config),
  });
}
