import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAnthropicClient } from "@/lib/ai/client";
import { resolveModel } from "@/lib/ai/router";

export async function GET(request) {
  const secret = request.headers.get("x-admin-secret");
  if (!secret || secret !== process.env.AQR_CONTROL_SECRET) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const admin = createAdminClient();
  const { data } = await admin
    .from("market_regime_reports")
    .select("que_importo_hoy, swing, position, long_term")
    .order("report_date", { ascending: false })
    .limit(1);
  const report = data?.[0];
  if (!report) return NextResponse.json({ error: "Sin reporte." }, { status: 404 });

  const anthropic = getAnthropicClient();
  if (!anthropic) return NextResponse.json({ ok: false, reason: "sin ANTHROPIC_API_KEY en getAnthropicClient" });

  const t0 = Date.now();
  try {
    const response = await anthropic.messages.create({
      model: resolveModel("economico"),
      max_tokens: 4000,
      system: "Traduces contenido financiero de español a inglés. Responde SOLO con un JSON válido con las mismas claves.",
      messages: [{ role: "user", content: JSON.stringify(report) }],
    });
    const ms = Date.now() - t0;
    const textBlock = response.content.find((b) => b.type === "text");
    return NextResponse.json({
      ok: true,
      ms,
      model: resolveModel("economico"),
      stopReason: response.stop_reason,
      textPreview: textBlock && textBlock.type === "text" ? textBlock.text.slice(0, 300) : null,
    });
  } catch (err) {
    const ms = Date.now() - t0;
    return NextResponse.json({ ok: false, ms, error: err?.message, status: err?.status, name: err?.name });
  }
}
