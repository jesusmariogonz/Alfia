import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("market_regime_reports")
    .select("id, report_date, que_importo_hoy, swing, position, long_term, contenido_en")
    .order("report_date", { ascending: false })
    .limit(1);
  return NextResponse.json({ ok: !error, error: error?.message, data });
}

export async function POST(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const body = await request.json();
  const { id, contenido_en } = body;
  if (!id || !contenido_en) {
    return NextResponse.json({ error: "Faltan campos." }, { status: 400 });
  }
  const admin = createAdminClient();
  const { error } = await admin
    .from("market_regime_reports")
    .update({ contenido_en })
    .eq("id", id);
  return NextResponse.json({ ok: !error, error: error?.message });
}
