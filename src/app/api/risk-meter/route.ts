import { NextResponse } from "next/server";
import { calcularMedidor } from "@/lib/analytics/risk-meter";

export const revalidate = 21600; // 6h — este indicador se recalcula a diario, no hace falta más seguido

export async function GET() {
  const resultado = await calcularMedidor({ dias: 90 });
  return NextResponse.json(resultado);
}
