/* ============================================================
   AQR LLM Provider Interface — selector de proveedor de razonamiento
   para HYPOTHESIZE, DESIGN y DECIDE. Mismo patrón que
   lib/aqr/compute/index.js: esas tres etapas solo llaman a
   getLlmProvider().llamar(...), nunca importan anthropic.js o
   deepseek.js directamente.

   DISCOVER se queda fuera a propósito — su fallback de búsqueda
   depende de la herramienta web_search_20250305 exclusiva de Claude,
   sin equivalente directo aquí; sigue llamando a lib/llm/cliente.js
   sin pasar por este selector.

   Contrato que todo proveedor debe cumplir:
     nombre: string
     disponible: boolean
     llamar({taskId, tipoTarea, tier, system, messages, maxTokens, effort, razonRouting})
       → {ok, text, content, stopReason, costoUsd, error?}

   Selección: AQR_LLM_PROVIDER=deepseek activa DeepSeek explícitamente;
   si no está configurada o DeepSeek no está disponible (sin
   DEEPSEEK_API_KEY), cae a anthropic — nunca falla por falta de
   proveedor.
   ============================================================ */

import * as anthropic from "./anthropic";
import * as deepseek from "./deepseek";

const PROVEEDORES = { anthropic, deepseek };

export function getLlmProvider() {
  const pedido = process.env.AQR_LLM_PROVIDER || "anthropic";
  const candidato = PROVEEDORES[pedido];
  if (candidato && candidato.disponible) return candidato;
  if (pedido !== "anthropic") {
    return { ...anthropic, advertencia: `Se pidió "${pedido}" pero no está disponible (falta DEEPSEEK_API_KEY); usando anthropic.` };
  }
  return anthropic;
}

export function listarProveedoresLlm() {
  return Object.values(PROVEEDORES).map((p) => ({ nombre: p.nombre, disponible: p.disponible }));
}
