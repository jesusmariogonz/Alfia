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

  // El valor corrupto mezcla claves numéricas (de la cadena doble-codificada)
  // con claves reales pegadas encima por spreads posteriores -- no es
  // recuperable de forma confiable. Se reinicia a los defaults del seed
  // original (migración 0015), preservando "pausado" si se puede leer.
  const rows = await db`SELECT valor FROM aqr_control_settings WHERE clave = 'config'`;
  let actual = rows[0]?.valor;
  if (typeof actual === "string") {
    try {
      actual = JSON.parse(actual);
    } catch {
      actual = null;
    }
  }
  const pausadoPrevio = typeof actual?.pausado === "boolean" ? actual.pausado : true;

  const limpio = {
    pausado: pausadoPrevio,
    presupuesto_mensual_usd: 50,
    limite_experimentos_mes: 20,
    limite_ciclo_minutos: 30,
  };

  await db`UPDATE aqr_control_settings SET valor = ${db.json(limpio)}, updated_at = now() WHERE clave = 'config'`;

  return NextResponse.json({ ok: true, valorAnteriorBruto: rows[0]?.valor, valorNuevo: limpio });
}
