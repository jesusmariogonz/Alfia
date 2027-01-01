import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo");
  const periodo = searchParams.get("periodo");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("pulso_reports")
    .select("id, tipo, periodo, contenido, contenido_en")
    .eq("tipo", tipo)
    .eq("periodo", periodo)
    .maybeSingle();
  return NextResponse.json({ ok: !error, error: error?.message, data });
}

export async function POST(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const body = await request.json();
  const { tipo, periodo, contenido_en } = body;
  if (!tipo || !periodo || !contenido_en) {
    return NextResponse.json({ error: "Faltan campos." }, { status: 400 });
  }
  const admin = createAdminClient();
  const { error } = await admin
    .from("pulso_reports")
    .update({ contenido_en })
    .eq("tipo", tipo)
    .eq("periodo", periodo);
  return NextResponse.json({ ok: !error, error: error?.message });
}
