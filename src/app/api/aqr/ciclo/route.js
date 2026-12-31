import { NextResponse } from "next/server";
import { correrCiclo } from "@/lib/aqr/engine/ciclo";

/* Disparo manual de un ciclo DISCOVER→DECIDE, gateado por el mismo
   secreto que el Control Center. La activación programada/autónoma es
   FASE 5 — por ahora todo ciclo lo inicia una persona a propósito. */

function autorizado(request) {
  const secret = request.headers.get("x-admin-secret");
  const expected = process.env.AQR_CONTROL_SECRET;
  return Boolean(expected) && secret === expected;
}

// 290s: lo más cerca posible del techo real de 300s (Fluid compute, plan
// actual). 240s se quedó corto: un ciclo que retoma una hipótesis PROPOSED
// (DESIGN+DEVELOP+EXPERIMENT reales, nada reciclado) puede tardar ~4min
// solo hasta VALIDATE, sin dejarle tiempo a DECIDE -- la sesión queda
// EN_CURSO para siempre porque un timeout real no deja correr ni el catch.
export const maxDuration = 290;

export async function POST(request) {
  if (!autorizado(request)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  try {
    const body = await request.json().catch(() => null);
    const resultado = await correrCiclo({
      disparadoPor: "manual",
      dominioForzado: body?.dominio || null,
      hipotesisForzadaCodigo: body?.hipotesis || null,
    });
    return NextResponse.json(resultado);
  } catch (err) {
    return NextResponse.json({ ok: false, error: err.message || String(err) }, { status: 500 });
  }
}
