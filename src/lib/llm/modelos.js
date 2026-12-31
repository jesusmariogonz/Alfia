/* Catálogo de modelos y precios (USD por millón de tokens).
   IDs y precios confirmados el 2026-12-26 contra
   platform.claude.com/docs/en/about-claude/pricing, después de que los
   anteriores (familia 4-5) fueran retirados el 2026-11-30 y rompieran
   silenciosamente toda llamada a Claude del sitio (moderación de
   comentarios incluida) con 404. Si vuelven a retirar un modelo,
   confírmalo ahí antes de actualizar (o usa LLM_MODEL_HAIKU /
   LLM_MODEL_SONNET / LLM_MODEL_OPUS para cambiar el ID sin deploy de
   código). Orden de la jerarquía: haiku → sonnet → opus. */

export const TIERS = ["haiku", "sonnet", "opus"];

export const MODELOS = {
  haiku: {
    id: process.env.LLM_MODEL_HAIKU || "claude-haiku-5-5",
    precio: { entrada: 0.10, salida: 0.50 },
  },
  sonnet: {
    id: process.env.LLM_MODEL_SONNET || "claude-sonnet-5-6",
    precio: { entrada: 2, salida: 10 },
  },
  opus: {
    id: process.env.LLM_MODEL_OPUS || "claude-opus-5-6",
    precio: { entrada: 4, salida: 20 },
  },
};

export function costoEstimado(tier, tokensEntrada, tokensSalida) {
  const p = MODELOS[tier].precio;
  return (tokensEntrada * p.entrada + tokensSalida * p.salida) / 1_000_000;
}

/** Siguiente nivel de la jerarquía, o null si ya es el último. */
export function siguienteTier(tier) {
  const i = TIERS.indexOf(tier);
  return i >= 0 && i < TIERS.length - 1 ? TIERS[i + 1] : null;
}
