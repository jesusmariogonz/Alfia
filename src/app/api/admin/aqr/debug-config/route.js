import { NextResponse } from "next/server";
import { obtenerExperimentoCompletoPorId } from "@/lib/aqr/db";

export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const id = Number(request.nextUrl.searchParams.get("id"));
  const experimento = await obtenerExperimentoCompletoPorId(id);
  if (!experimento) return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  return NextResponse.json({
    tipoConfig: typeof experimento.config,
    esArray: Array.isArray(experimento.config),
    config: experimento.config,
  });
}
