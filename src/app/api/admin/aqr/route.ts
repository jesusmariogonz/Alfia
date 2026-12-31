import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isOwner } from "@/lib/aqr/owner";
import { setControlSettings } from "@/lib/aqr/db";
import { correrCiclo } from "@/lib/aqr/engine/ciclo";

export const maxDuration = 290;

async function requireOwner(request: NextRequest) {
  const secret = request.headers.get("x-admin-secret");
  if (secret && process.env.AQR_CONTROL_SECRET && secret === process.env.AQR_CONTROL_SECRET) {
    return true;
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return isOwner(user?.email);
}

export async function POST(request: NextRequest) {
  if (!(await requireOwner(request))) {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const action = body?.action;

  try {
    if (action === "pause") {
      await setControlSettings({ pausado: true });
      return NextResponse.json({ ok: true });
    }
    if (action === "resume") {
      await setControlSettings({ pausado: false });
      return NextResponse.json({ ok: true });
    }
    if (action === "trigger") {
      const result = await correrCiclo({ disparadoPor: "manual" });
      return NextResponse.json({ ok: true, result });
    }
    return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 502 },
    );
  }
}
