import { NextResponse } from "next/server";
import postgres from "postgres";

export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const id = Number(request.nextUrl.searchParams.get("id"));
  const db = postgres(process.env.AQR_DATABASE_URL, { ssl: "require", prepare: false });
  const rows = await db`SELECT config, pg_typeof(config)::text AS tipo_pg, jsonb_typeof(config) AS jsonb_tipo FROM aqr_experiments WHERE id = ${id}`;
  const row = rows[0];
  const lit = await db`SELECT '{"a":1}'::jsonb AS x`;
  const testObj = { universo: ["AAA"], periodo_inicio: "2020-01-01" };
  const testInsert = await db`SELECT ${JSON.stringify(testObj)}::jsonb AS x, jsonb_typeof(${JSON.stringify(testObj)}::jsonb) AS tipo`;
  const testInsert2 = await db`SELECT ${db.json(testObj)} AS x, jsonb_typeof(${db.json(testObj)}) AS tipo`;
  return NextResponse.json({
    tipoConfig: typeof row?.config,
    tipoColumnaPg: row?.tipo_pg,
    jsonbTipo: row?.jsonb_tipo,
    muestra: typeof row?.config === "string" ? row.config.slice(0, 80) : row?.config,
    literalTipo: typeof lit[0]?.x,
    literalValor: lit[0]?.x,
    testTipo: typeof testInsert[0]?.x,
    testJsonbTipo: testInsert[0]?.tipo,
    testValor: testInsert[0]?.x,
    test2Tipo: typeof testInsert2[0]?.x,
    test2JsonbTipo: testInsert2[0]?.tipo,
    test2Valor: testInsert2[0]?.x,
  });
}
