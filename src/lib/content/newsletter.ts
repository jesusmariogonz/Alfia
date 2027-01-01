import { getAnthropicClient } from "@/lib/ai/client";
import { resolveModel } from "@/lib/ai/router";
import { UNIVERSE, getCloses } from "@/lib/market-data";

const FALLBACK_RECAP =
  "The AI engine is not configured in this environment (ANTHROPIC_API_KEY is missing), so this weekly recap is a placeholder.";

/**
 * Genera el contenido del newsletter semanal a partir del movimiento de
 * precios de `lib/market-data` (cierres reales de Yahoo Finance). Cuando se conecte
 * una fuente de noticias real, este es el único lugar que necesita cambiar
 * para reflejarlas.
 */
export async function buildWeeklyNewsletter(): Promise<{ subject: string; html: string }> {
  const movers = (
    await Promise.all(
      UNIVERSE.map(async (asset) => {
        const closes = await getCloses(asset.symbol);
        if (!closes) return null;
        const last = closes[closes.length - 1].close;
        const weekAgo = closes[Math.max(0, closes.length - 6)].close;
        return { symbol: asset.symbol, name: asset.name, weekChangePct: last / weekAgo - 1 };
      }),
    )
  )
    .filter((m) => m !== null)
    .sort((a, b) => b.weekChangePct - a.weekChangePct);

  const topGainers = movers.slice(0, 3);
  const topLosers = movers.slice(-3).reverse();

  const anthropic = getAnthropicClient();
  let recap = FALLBACK_RECAP;

  if (anthropic) {
    const prompt = `Escribe un resumen semanal de mercado en inglés, en tono claro y directo, de máximo 150 palabras, para un newsletter de inversión. Los activos que más subieron esta semana: ${topGainers.map((m) => `${m.symbol} (${(m.weekChangePct * 100).toFixed(1)}%)`).join(", ")}. Los que más bajaron: ${topLosers.map((m) => `${m.symbol} (${(m.weekChangePct * 100).toFixed(1)}%)`).join(", ")}. No inventes noticias específicas — habla en términos generales de movimiento de precios y volatilidad.`;

    const completion = await anthropic.messages.create({
      model: resolveModel("economico"),
      max_tokens: 400,
      messages: [{ role: "user", content: prompt }],
    });
    recap = completion.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n");
  }

  const html = `
    <div style="font-family: -apple-system, sans-serif; max-width: 560px; margin: 0 auto; color: #14171A;">
      <h1 style="font-size: 20px;">Weekly market recap</h1>
      <p style="line-height: 1.6;">${recap}</p>
      <h2 style="font-size: 16px; margin-top: 24px;">Top gainers</h2>
      <ul>${topGainers.map((m) => `<li>${m.symbol} — ${m.name}: +${(m.weekChangePct * 100).toFixed(1)}%</li>`).join("")}</ul>
      <h2 style="font-size: 16px;">Top losers</h2>
      <ul>${topLosers.map((m) => `<li>${m.symbol} — ${m.name}: ${(m.weekChangePct * 100).toFixed(1)}%</li>`).join("")}</ul>
      <p style="font-size: 12px; color: #8B939B; margin-top: 24px;">This is educational information, not regulated financial advice.</p>
      <p style="font-size: 12px; color: #8B939B;">
        <a href="{{unsubscribe_url}}" style="color: #8B939B;">Unsubscribe from this newsletter</a>
      </p>
    </div>
  `;

  return { subject: "Your weekly market recap — Alfia", html };
}
