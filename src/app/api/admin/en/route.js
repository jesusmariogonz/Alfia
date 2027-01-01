import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

const auth = (r) => r.headers.get("x-admin-secret") === process.env.AQR_CONTROL_SECRET && process.env.AQR_CONTROL_SECRET;

export async function GET(request) {
  if (!auth(request)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const { data, error } = await createAdminClient()
    .from("pulso_reports")
    .select("id, tipo, periodo_inicio, contenido, postura, contenido_en")
    .order("periodo_inicio", { ascending: false })
    .limit(12);
  return NextResponse.json({ error: error?.message, data });
}

export async function POST(request) {
  if (!auth(request)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  const { id, contenido_en } = await request.json();
  const { error } = await createAdminClient().from("pulso_reports").update({ contenido_en }).eq("id", id);
  return NextResponse.json({ ok: !error, error: error?.message });
}
