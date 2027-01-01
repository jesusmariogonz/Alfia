/* Cliente de la API de DeepSeek (OpenAI-compatible), espejo de
   cliente.js (llamarClaude) para que HYPOTHESIZE/DESIGN/DECIDE puedan
   usar uno u otro sin cambiar su propio código — ver
   lib/aqr/llm/index.js, que selecciona el proveedor.

   Por qué existe: HYPOTHESIZE/DESIGN/DECIDE corren en el tier "opus"
   ($4/$20 por millón de tokens), el más caro del catálogo. DeepSeek
   ofrece calidad comparable a una fracción del precio — confirmado
   con pruebas reales contra los prompts de producción antes de
   integrarlo (ver docs/aqr/06-deepseek-provider.md).

   DISCOVER se queda fuera a propósito: su fallback de búsqueda depende
   de la herramienta web_search_20250305 exclusiva de Claude.
   ============================================================ */

import { enIngles } from "@/lib/llm/idioma";
import { ensureLlmSchema, registrarLlmLlamada } from "@/lib/db";

const DEEPSEEK_API = "https://api.deepseek.com/chat/completions";
const DEEPSEEK_BALANCE_API = "https://api.deepseek.com/user/balance";

/** Saldo REAL de la cuenta de DeepSeek -- a diferencia de getConsumoMes()
 *  (que suma lo que AQR mismo estimó que gastó), esto le pregunta
 *  directo a DeepSeek cuánto queda de verdad. null si no se pudo
 *  consultar (sin key, error de red, respuesta inesperada) -- el
 *  llamador decide qué hacer con eso; nunca se inventa un saldo. */
export async function consultarSaldoDeepSeek() {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(DEEPSEEK_BALANCE_API, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const info = data?.balance_infos?.find((b) => b.currency === "USD") || data?.balance_infos?.[0];
    if (!info) return null;
    return {
      disponible: data.is_available !== false,
      saldoUsd: parseFloat(info.total_balance),
    };
  } catch {
    return null;
  }
}

// Ver la misma constante en ../llm/cliente.js -- mismo motivo: sin esto una
// respuesta colgada de la API se traga el presupuesto entero de la función
// (290s en Vercel), dejando la sesión de AQR en EN_CURSO para siempre.
// Bajado de 120s a 90s el 2026-12-28: en el peor caso, un solo ciclo puede
// hacer varias llamadas seguidas (hasta 3 intentos de HYPOTHESIZE, más
// DESIGN) antes de llegar a DEVELOP -- con 120s cada una, la suma por sí
// sola ya superaba los 290s y Vercel mataba la función en seco sin que
// este timeout (que sí se maneja con gracia) llegara siquiera a disparar.
// Ver también LIMITE_TRABAJO_MS en engine/ciclo.js, que corta el ciclo
// completo antes de arrancar una etapa más si ya no queda margen.
const TIMEOUT_MS = 90_000;

// Los tres tiers abstractos de AQR (haiku/sonnet/opus) mapean todos al
// modelo más barato de DeepSeek -- a pedido del usuario (2026-12-28),
// para ahorrar costos: deepseek-flash cuesta una fracción de
// deepseek-v4-pro en las tres categorías de precio (ver PRECIOS abajo:
// ~7x más barato en cache hit, ~4.4x en cache miss, ~3.3x en salida).
// Antes "opus" (DESIGN/DEVELOP/DECIDE, las tareas de más juicio) usaba
// deepseek-v4-pro; si en el futuro la calidad de deepseek-flash resulta
// insuficiente para alguna de esas etapas, el cambio es acá, un mapeo,
// no hace falta tocar cada etapa.
export const MODELOS = {
  haiku: "deepseek-flash",
  sonnet: "deepseek-flash",
  opus: "deepseek-flash",
};

// USD por millón de tokens — ver https://api-docs.deepseek.com/quick_start/pricing
// (confirmado en vivo 2026-12-26). hit/miss = cache de prompt; DeepSeek
// cachea automático del lado del servidor, no hay que pedirlo.
const PRECIOS = {
  "deepseek-flash":  { hitOffPeak: 0.003, hitPeak: 0.006, missOffPeak: 0.15, missPeak: 0.30, outOffPeak: 0.60, outPeak: 1.20 },
  "deepseek-v4-pro": { hitOffPeak: 0.022, hitPeak: 0.044, missOffPeak: 0.66, missPeak: 1.32, outOffPeak: 1.98, outPeak: 3.96 },
};

/** Horario pico de DeepSeek: 01:00-04:00 y 06:00-10:00 UTC, lun-vie,
 *  excepto feriados chinos. Esa excepción no se modela aquí — este
 *  cálculo es para el seguimiento interno de presupuesto de AQR, no
 *  una factura, así que un margen de error de algunos días al año es
 *  aceptable. */
function esHoraPico(d = new Date()) {
  const dia = d.getUTCDay();
  if (dia === 0 || dia === 6) return false;
  const h = d.getUTCHours();
  return (h >= 1 && h < 4) || (h >= 6 && h < 10);
}

function calcularCosto(modelo, usage) {
  const precios = PRECIOS[modelo];
  if (!precios || !usage) return 0;
  const pico = esHoraPico();
  const hit = usage.prompt_cache_hit_tokens || 0;
  const miss = usage.prompt_cache_miss_tokens || 0;
  const salida = usage.completion_tokens || 0;
  return (
    (hit / 1e6) * (pico ? precios.hitPeak : precios.hitOffPeak) +
    (miss / 1e6) * (pico ? precios.missPeak : precios.missOffPeak) +
    (salida / 1e6) * (pico ? precios.outPeak : precios.outOffPeak)
  );
}

/**
 * Mismo contrato de entrada/salida que llamarClaude en cliente.js, para
 * que el selector de proveedor (lib/aqr/llm/index.js) sea intercambiable.
 * No soporta `o.tools` (DISCOVER no pasa por aquí).
 * @returns {{ok:boolean,status:number,text:string,content:Array,stopReason:?string,errorBody:string,tokensEntrada:number,tokensSalida:number,latenciaMs:number,costoUsd:number,error?:string}}
 */
export async function llamarDeepSeek(o) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  // o.modeloForzado salta el mapeo por tier, para cuando una llamada en
  // particular necesita el modelo más capaz aunque su tier ya resuelva al
  // barato. develop.js lo usó así entre el 2026-12-28 y el 2026-12-29
  // (ver su propio comentario); a partir de ahí, a pedido explícito del
  // usuario ("todos todos" los procesos de DeepSeek al modelo más barato),
  // ningún llamador pasa modeloForzado -- queda soportado por si hace
  // falta reintroducir una excepción puntual más adelante.
  const modelo = o.modeloForzado || MODELOS[o.tier] || MODELOS.sonnet;
  const inicio = Date.now();
  let r = {
    ok: false, status: 0, text: "", content: [], stopReason: null, errorBody: "",
    tokensEntrada: 0, tokensSalida: 0, latenciaMs: 0, costoUsd: 0,
  };

  if (!apiKey) {
    r.error = "Falta configurar DEEPSEEK_API_KEY.";
    return r;
  }

  const controlador = new AbortController();
  const timeoutMs = o.timeoutMs || TIMEOUT_MS;
  const temporizador = setTimeout(() => controlador.abort(), timeoutMs);
  try {
    const res = await fetch(DEEPSEEK_API, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelo,
        max_tokens: o.maxTokens,
        messages: [{ role: "system", content: enIngles(o.system) }, ...o.messages],
        // "thinking" (razonamiento extendido) por defecto -- ayuda en
        // HYPOTHESIZE/DESIGN/DECIDE, que sí requieren juicio. DEVELOP lo
        // apaga explícitamente (o.pensar: false, ver develop.js): ahí la
        // tarea es transcribir mecánicamente un diseño ya 100% fijado por
        // DESIGN a código, no explorar ni decidir nada -- "thinking" solo
        // agrega latencia sin un beneficio claro, y es sospechoso de ser
        // buena parte de por qué DEVELOP tardaba más de 200s generando
        // ~28000 tokens de código complejo (confirmado en vivo con AQR-020,
        // 2026-12-28).
        thinking: o.pensar === false ? { type: "disabled" } : { type: "enabled" },
        reasoning_effort: "low",
        response_format: { type: "json_object" },
      }),
      signal: controlador.signal,
    });
    r.status = res.status;
    r.latenciaMs = Date.now() - inicio;
    if (res.ok) {
      const data = await res.json();
      const choice = data?.choices?.[0];
      r.ok = true;
      r.text = choice?.message?.content || "";
      r.content = choice?.message?.content ? [{ type: "text", text: choice.message.content }] : [];
      r.stopReason = choice?.finish_reason === "length" ? "max_tokens" : choice?.finish_reason || null;
      r.tokensEntrada = (data?.usage?.prompt_cache_hit_tokens || 0) + (data?.usage?.prompt_cache_miss_tokens || 0);
      r.tokensSalida = data?.usage?.completion_tokens || 0;
      r.costoUsd = calcularCosto(modelo, data?.usage);
    } else {
      r.errorBody = await res.text().catch(() => "");
      // DeepSeek devuelve 402 cuando la cuenta se queda sin saldo real --
      // respaldo de la verificación proactiva (consultarSaldoDeepSeek), por
      // si el saldo cambió entre que se consultó y que se hizo esta llamada.
      r.saldoAgotado = res.status === 402;
    }
  } catch (err) {
    r.latenciaMs = Date.now() - inicio;
    r.error = err.name === "AbortError" ? `Tiempo de espera agotado tras ${timeoutMs / 1000}s llamando a DeepSeek.` : String(err.message || err);
  } finally {
    clearTimeout(temporizador);
  }

  try {
    await ensureLlmSchema();
    await registrarLlmLlamada({
      taskId: o.taskId,
      tipoTarea: o.tipoTarea,
      modelo,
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
    console.error("registro LLM (deepseek):", err.message || err);
  }
  return r;
}
