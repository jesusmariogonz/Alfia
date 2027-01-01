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
    .select("report_date, contenido_en")
    .order("report_date", { ascending: false })
    .limit(1);
  return NextResponse.json({ ok: !error, error: error?.message, data });
}
