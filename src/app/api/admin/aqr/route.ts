import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isOwner } from "@/lib/aqr/owner";
import { setAqrPausado, dispararCicloAqr } from "@/lib/aqr/remote";

async function requireOwner() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return isOwner(user?.email);
}

export async function POST(request: NextRequest) {
  if (!(await requireOwner())) {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const action = body?.action;

  try {
    if (action === "pause") {
      await setAqrPausado(true);
      return NextResponse.json({ ok: true });
    }
    if (action === "resume") {
      await setAqrPausado(false);
      return NextResponse.json({ ok: true });
    }
    if (action === "trigger") {
      const result = await dispararCicloAqr();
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
