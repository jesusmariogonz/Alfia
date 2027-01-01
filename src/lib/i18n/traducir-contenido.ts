import { getAnthropicClient } from "@/lib/ai/client";
import { resolveModel } from "@/lib/ai/router";

const SYSTEM_PROMPT =
  "Traduces contenido financiero de Alfia de español a inglés para usuarios " +
  "de trading/inversión. Responde ÚNICAMENTE con un objeto JSON válido que " +
  "tenga EXACTAMENTE las mismas claves y la misma estructura (mismos arreglos, " +
  "mismos objetos anidados) que el JSON que recibes -- solo traduce los valores " +
  "de texto al inglés. No agregues, quites ni resumas claves. No inventes ni " +
  "agregues información. No traduzcas símbolos (ej. '↑', '↓', '→'), números, " +
  "fechas ni tickers.";

/**
 * Traduce un objeto JSON completo (contenido de `pulso_reports` o la forma
 * equivalente de `market_regime_reports`) a inglés en una sola llamada.
 * Devuelve `null` si algo falla (sin API key, red, JSON inválido) para que
 * el llamador haga fallback silencioso al contenido en español sin cachear
 * el error.
 */
export async function traducirContenido<T extends Record<string, unknown>>(
  contenido: T,
): Promise<T | null> {
  const anthropic = getAnthropicClient();
  if (!anthropic) return null;

  try {
    const response = await anthropic.messages.create({
      model: resolveModel("economico"),
      max_tokens: 4000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: JSON.stringify(contenido) }],
    });
    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") return null;
    const jsonMatch = textBlock.text.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : textBlock.text);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as T;
  } catch {
    return null;
  }
}

const TIMEOUT_MS = 18000;

/**
 * Igual que `traducirContenido`, pero con un timeout corto para no retrasar
 * demasiado una carga de página: si la traducción no llega a tiempo, se
 * descarta (y no se cachea) en vez de bloquear el render.
 */
export async function traducirContenidoConTimeout<T extends Record<string, unknown>>(
  contenido: T,
): Promise<T | null> {
  return Promise.race([
    traducirContenido(contenido),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS)),
  ]);
}
