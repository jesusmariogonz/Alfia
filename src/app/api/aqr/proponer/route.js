import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isOwner } from "@/lib/aqr/owner";
import { obtenerResumenHipotesisPasadas } from "@/lib/aqr/db";
import { getLlmProvider } from "@/lib/aqr/llm";
import { elegirModelo } from "@/lib/llm/router";

/* ============================================================
   POST /api/aqr/proponer -- primer paso del flujo "propón tu
   hipótesis": el usuario escribe una suposición en texto libre y
   esto responde (a) si algo parecido ya se probó en el laboratorio
   (con el veredicto real, para no repetir trabajo) y (b) si está
   planteada como una hipótesis que se pueda poner a prueba, o le
   faltan elementos (universo, horizonte, métrica de éxito...) que
   habría que pedirle después en una conversación de seguimiento.

   No crea nada todavía: solo informa. Crear la hipótesis de verdad
   (vía proponerHipotesisManual en control/route.js) y correrla es
   un paso aparte, a propósito, para que el usuario decida si sigue
   antes de que se gaste presupuesto real en DESIGN/EXPERIMENT.

   Temporalmente solo para el dueño (isOwner) mientras se prueba --
   abrir a cualquier usuario logueado, y luego a cuotas/pago, es el
   siguiente paso una vez validado esto.
   ============================================================ */

const SYSTEM = `Eres el director de investigación del laboratorio cuantitativo AQR.
Un usuario te escribe una suposición sobre mercados en texto libre, sin estructura.
Tu trabajo tiene dos partes:

1. Revisa la lista de hipótesis ya probadas por el laboratorio (abajo) y dime si
   alguna es esencialmente la misma idea (mismo mecanismo, aunque el universo o
   la redacción cambien) -- si la hay, cita su código y su veredicto real.
2. Evalúa si lo que escribió el usuario ya se puede convertir en una hipótesis
   cuantitativa concreta y ponerla a prueba, o si le faltan elementos esenciales:
   un universo de activos, un horizonte temporal, una métrica de éxito clara, o
   un fundamento (por qué existiría este efecto). La mayoría de las veces faltará
   algo -- es normal, el usuario no conoce esta estructura.

Responde SOLO con un objeto JSON, sin texto antes ni después, con esta forma:
{
  "ya_probada": { "codigo": "AQR-XXX", "nombre": "...", "veredicto": "VALIDATED|REJECTED|MIXED", "explicacion": "..." } | null,
  "es_hipotesis_utilizable": boolean,
  "elementos_faltantes": ["universo", "horizonte", "metrica_exito", "fundamento"],
  "respuesta_para_el_usuario": "2-4 frases en español, directas y claras, dirigidas al usuario: qué encontraste (o que no hay nada parecido), y si falta algo, qué le preguntarías para completarla. No uses jerga interna (DISCOVER, DESIGN, etc.)."
}`;

function historialTexto(historial) {
  return historial
    .map((h, i) => `- ${h.codigo} [${h.clasificacion}]: ${h.nombre} -- ${i < 60 ? h.descripcion : (h.descripcion || "").slice(0, 150)} (universo: ${(h.universo || "N/D").slice(0, 100)})`)
    .join("\n") || "(ninguna todavía)";
}

export async function POST(request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!isOwner(user?.email)) {
    return NextResponse.json({ error: "Esta función todavía no está abierta al público -- en pruebas." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const texto = typeof body?.texto === "string" ? body.texto.trim() : "";
  if (!texto) {
    return NextResponse.json({ error: "Falta el texto de la hipótesis." }, { status: 400 });
  }
  if (texto.length > 1500) {
    return NextResponse.json({ error: "Muy largo -- resúmelo en menos de 1500 caracteres." }, { status: 400 });
  }

  const historial = await obtenerResumenHipotesisPasadas(400);
  const historialStr = historialTexto(historial);
  const decision = elegirModelo({ tipo: "analisis_datos", complejidad: "media", razonamiento: true, costoError: "bajo", contextoTokens: historialStr.length / 4 });
  const taskId = globalThis.crypto.randomUUID();

  const r = await getLlmProvider().llamar({
    taskId,
    tipoTarea: "chequeo_hipotesis_usuario",
    tier: decision.tier,
    system: SYSTEM,
    messages: [{
      role: "user",
      content: `Hipótesis ya probadas por el laboratorio:\n${historialStr}\n\nLo que escribió el usuario:\n"${texto}"`,
    }],
    maxTokens: 1500,
    effort: "low",
    razonRouting: decision.razon,
  });

  if (!r.ok) {
    return NextResponse.json({ error: r.error || "El modelo no respondió." }, { status: 502 });
  }

  const inicio = r.text.indexOf("{");
  const fin = r.text.lastIndexOf("}");
  if (inicio === -1 || fin === -1) {
    return NextResponse.json({ error: "Respuesta del modelo no se pudo interpretar." }, { status: 502 });
  }

  let parsed;
  try {
    parsed = JSON.parse(r.text.slice(inicio, fin + 1));
  } catch {
    return NextResponse.json({ error: "JSON inválido en la respuesta del modelo." }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    yaProbada: parsed.ya_probada || null,
    esHipotesisUtilizable: Boolean(parsed.es_hipotesis_utilizable),
    elementosFaltantes: Array.isArray(parsed.elementos_faltantes) ? parsed.elementos_faltantes : [],
    respuesta: parsed.respuesta_para_el_usuario || "",
    costoUsd: r.costoUsd || 0,
  });
}
