import { NextResponse } from "next/server";
import { llamarClaude } from "@/lib/llm/cliente";

function autorizado(request) {
  const secret = request.headers.get("x-admin-secret");
  const expected = process.env.AQR_CONTROL_SECRET;
  return Boolean(expected) && secret === expected;
}

export async function GET(request) {
  if (!autorizado(request)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const r = await llamarClaude({
    taskId: "debug-" + Date.now(),
    tipoTarea: "debug",
    tier: "haiku",
    system: "Responde solo con la palabra OK.",
    messages: [{ role: "user", content: "di OK" }],
    maxTokens: 50,
    effort: "low",
  });
  return NextResponse.json({
    ok: r.ok,
    status: r.status,
    error: r.error || null,
    errorBody: r.errorBody || null,
    text: r.text || null,
  });
}
