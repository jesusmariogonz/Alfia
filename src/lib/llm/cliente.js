/* Cliente central de la API de Anthropic. Toda llamada a Claude del
   sitio pasa por aquí para que quede registrada (modelo, tokens, costo,
   latencia, éxito, razón de routing/escalación). El registro es "best
   effort": si la base falla, la llamada NO se rompe. */

import { enIngles } from "@/lib/llm/idioma";
import { MODELOS, costoEstimado } from "./modelos";
import { ensureLlmSchema, registrarLlmLlamada } from "@/lib/db";

const ANTHROPIC_API = "https://api.anthropic.com/v1/messages";

// Sin esto, una respuesta colgada de la API cuelga la función entera hasta
// el límite duro de Vercel (290s) -- observado en vivo dos veces seguidas
// en ciclos de AQR, dejando la sesión en EN_CURSO para siempre. Bajado de
// 120s a 90s el 2026-12-28: un solo ciclo puede hacer varias llamadas
// seguidas (hasta 3 intentos de HYPOTHESIZE, más DESIGN) antes de llegar
// a DEVELOP, y con 120s cada una la suma ya superaba los 290s por sí
// sola. Ver también LIMITE_TRABAJO_MS en engine/ciclo.js.
const TIMEOUT_MS = 90_000;

/**
 * @param {object} o
 * @param {string} o.taskId        agrupa la llamada inicial y sus escalaciones
 * @param {string} o.tipoTarea
 * @param {"haiku"|"sonnet"|"opus"} o.tier
 * @param {string} o.system
 * @param {Array}  o.messages
 * @param {number} o.maxTokens
 * @param {string} [o.razonRouting]
 * @param {string} [o.escaladaDesde]    tier anterior si esto es una escalación
 * @param {string} [o.razonEscalacion]
 * @param {Array}  [o.tools]            tools server-side de Anthropic (ej. web_search_20250305)
 * @param {"low"|"medium"|"high"} [o.effort]  acota el razonamiento extendido (activo por defecto en
 *   los modelos de la familia 5.x) — sin esto, el modelo puede gastar miles de tokens pensando antes
 *   de responder, y cortar la respuesta a mitad de un JSON si maxTokens no deja margen suficiente.
 * @returns {{ok:boolean,status:number,text:string,content:Array,stopReason:?string,errorBody:string,tokensEntrada:number,tokensSalida:number,latenciaMs:number,costoUsd:number,error?:string}}
 */
export async function llamarClaude(o) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const modelo = MODELOS[o.tier];
  const inicio = Date.now();
  let r = {
    ok: false, status: 0, text: "", errorBody: "",
    tokensEntrada: 0, tokensSalida: 0, latenciaMs: 0, costoUsd: 0,
  };

  if (!apiKey) {
    r.error = "Falta configurar ANTHROPIC_API_KEY.";
    return r; // sin llamada de red: no se registra
  }

  const controlador = new AbortController();
  const timeoutMs = o.timeoutMs || TIMEOUT_MS;
  const temporizador = setTimeout(() => controlador.abort(), timeoutMs);
  try {
    const res = await fetch(ANTHROPIC_API, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelo.id,
        max_tokens: o.maxTokens,
        system: enIngles(o.system),
        messages: o.messages,
        ...(o.tools ? { tools: o.tools } : {}),
        ...(o.effort ? { output_config: { effort: o.effort } } : {}),
      }),
      signal: controlador.signal,
    });
    r.status = res.status;
    r.latenciaMs = Date.now() - inicio;
    if (res.ok) {
      const data = await res.json();
      r.ok = true;
      // Con tools server-side (ej. web_search) el content trae varios
      // bloques (server_tool_use, web_search_tool_result, text...); se
      // concatena todo bloque de texto en vez de asumir que es el único
      // (content[0]) — sigue siendo igual para una llamada sin tools.
      r.content = data?.content || [];
      r.text = r.content.filter((b) => b.type === "text").map((b) => b.text).join("\n") || "";
      r.stopReason = data?.stop_reason || null;
      r.tokensEntrada = data?.usage?.input_tokens || 0;
      r.tokensSalida = data?.usage?.output_tokens || 0;
      r.costoUsd = costoEstimado(o.tier, r.tokensEntrada, r.tokensSalida);
    } else {
      r.errorBody = await res.text().catch(() => "");
      // Anthropic no tiene un endpoint de saldo como DeepSeek -- no hay forma
      // de chequear proactivamente. Esto es una heurística sobre el error real
      // (400, mensaje de credit balance) para detectar el límite real de la
      // cuenta cuando de verdad se agota, en vez de un tope mensual inventado.
      r.saldoAgotado = res.status === 400 && /credit balance/i.test(r.errorBody);
    }
  } catch (err) {
    r.latenciaMs = Date.now() - inicio;
    r.error = err.name === "AbortError" ? `Tiempo de espera agotado tras ${timeoutMs / 1000}s llamando a Anthropic.` : String(err.message || err);
  } finally {
    clearTimeout(temporizador);
  }

  try {
    await ensureLlmSchema();
    await registrarLlmLlamada({
      taskId: o.taskId,
      tipoTarea: o.tipoTarea,
      modelo: modelo.id,
      tier: o.tier,
      tokensEntrada: r.tokensEntrada,
      tokensSalida: r.tokensSalida,
      costoUsd: r.costoUsd,
      latenciaMs: r.latenciaMs,
      exito: r.ok,
      httpStatus: r.status || null,
      escaladaDesde: o.escaladaDesde,
      razonEscalacion: o.razonEscalacion,
      razonRouting: o.razonRouting,
    });
  } catch (err) {
    console.error("registro LLM:", err.message || err);
  }
  return r;
}
