import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

/**
 * Renueva el token de LinkedIn (dura ~60 días). Abrir en el navegador
 * /api/linkedin/setup?secret=<CRON_SECRET>, autorizar, y copiar los dos valores
 * que muestra a las variables de entorno en Vercel. No guarda nada.
 */
export async function GET(request: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
  if (!secreto || !clientId || !clientSecret) {
    return NextResponse.json(
      { error: "Faltan CRON_SECRET, LINKEDIN_CLIENT_ID o LINKEDIN_CLIENT_SECRET." },
      { status: 500 },
    );
  }

  const url = request.nextUrl;
  const redirectUri = `${url.origin}/api/linkedin/setup`;
  // LinkedIn devuelve `state`; va una huella de la clave, nunca la clave.
  const state = createHmac("sha256", secreto).update("linkedin-setup").digest("hex");
  const code = url.searchParams.get("code");

  if (!code) {
    if (url.searchParams.get("secret") !== secreto) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
    const destino = new URL("https://www.linkedin.com/oauth/v2/authorization");
    destino.search = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: "openid profile w_member_social",
      state,
    }).toString();
    return NextResponse.redirect(destino);
  }

  if (url.searchParams.get("state") !== state) {
    return NextResponse.json({ error: "State inválido." }, { status: 401 });
  }

  const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  const token = await res.json().catch(() => ({}));
  if (!res.ok) {
    return NextResponse.json({ error: "LinkedIn no entregó el token.", detalle: token }, { status: 400 });
  }
  const yo = await fetch("https://api.linkedin.com/v2/userinfo", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  }).then((r) => r.json()).catch(() => ({}));

  const texto = [
    `LINKEDIN_ACCESS_TOKEN=${token.access_token}`,
    `LINKEDIN_PERSON_URN=${yo.sub ? `urn:li:person:${yo.sub}` : "(no se pudo obtener)"}`,
    `Expira en ~${token.expires_in ? Math.round(token.expires_in / 86400) : "?"} días.`,
  ].join("\n\n");
  return new NextResponse(texto, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
