import { NextResponse } from "next/server";
import postgres from "postgres";

/** Repara una sola vez aqr_control_settings.valor, corrompido por el bug
 *  de JSON.stringify(x)::jsonb (ver commit a00e78a) -- múltiples llamadas
 *  a setControlSettings() antes del fix lo fueron doble/triple-codificando
 *  cada vez. Desenvuelve JSON.parse hasta llegar a un objeto real con las
 *  llaves esperadas, y lo reescribe con db.json() (ya corregido). */
export async function POST(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const db = postgres(process.env.AQR_DATABASE_URL, { ssl: "require", prepare: false });

  const rows = await db`SELECT valor FROM aqr_control_settings WHERE clave = 'config'`;
  let valor = rows[0]?.valor;
  const capas = [];
  let vueltas = 0;
  while (typeof valor === "string" && vueltas < 10) {
    capas.push(valor.length);
    valor = JSON.parse(valor);
    vueltas++;
  }

  if (!valor || typeof valor !== "object" || typeof valor.pausado !== "boolean") {
    return NextResponse.json(
      { error: "No se pudo recuperar un objeto válido.", vueltas, capas, valorFinal: valor },
      { status: 500 },
    );
  }

  await db`UPDATE aqr_control_settings SET valor = ${db.json(valor)}, updated_at = now() WHERE clave = 'config'`;

  return NextResponse.json({ ok: true, vueltasDesenvueltas: vueltas, valorReparado: valor });
}
