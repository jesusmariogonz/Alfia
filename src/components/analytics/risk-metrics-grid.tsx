import { getServerLocale } from "@/i18n/server";
import type { RiskMetrics } from "@/lib/analytics/metrics";
import { InfoModal } from "@/components/ui/info-modal";

function pct(n: number, digits = 1) {
  return `${(n * 100).toFixed(digits)}%`;
}

export async function RiskMetricsGrid({ metrics }: { metrics: RiskMetrics }) {
  const en = (await getServerLocale()) === "en";
  const l = (es: string, ingles: string) => (en ? ingles : es);
  const items = [
    {
      label: l("Retorno anualizado", "Annualized return"),
      value: pct(metrics.annualizedReturn),
      tone: metrics.annualizedReturn >= 0 ? "text-data-up" : "text-data-down",
      explanation:
        l("Cuánto habría ganado o perdido este activo por año, en promedio, durante el periodo mostrado. Se calcula con los retornos diarios y se anualiza para poder comparar activos con distinto historial.", "How much the asset gained or lost per year on average over the period."),
    },
    {
      label: l("Volatilidad anualizada", "Annualized volatility"),
      value: pct(metrics.annualizedVolatility),
      tone: "text-text",
      explanation:
        l("Qué tanto se mueve el precio del activo, hacia arriba o hacia abajo, en un año típico. Más alta = precio más impredecible en el corto plazo, no necesariamente peor rendimiento.", "How much the price swings, up or down, in a typical year."),
    },
    {
      label: l("Sharpe ratio", "Sharpe ratio"),
      value: metrics.sharpeRatio.toFixed(2),
      tone: "text-text",
      explanation:
        l("Retorno obtenido por cada unidad de riesgo asumido (retorno ÷ volatilidad, ajustado por una tasa libre de riesgo). Arriba de 1 se considera bueno; negativo significa que el riesgo no se vio compensado con retorno.", "Return earned per unit of risk taken. Above 1 is considered good; negative means the risk was not rewarded."),
    },
    {
      label: l("Máximo drawdown", "Max drawdown"),
      value: pct(metrics.maxDrawdown),
      tone: "text-data-down",
      explanation:
        l("La caída más grande que tuvo el activo desde un máximo hasta el mínimo posterior, en el periodo mostrado. Es la peor pérdida que habrías visto si compraste en el peor momento.", "The largest fall from a peak to a later low over the period."),
    },
    {
      label: l("VaR diario (95%)", "Daily VaR (95%)"),
      value: pct(metrics.valueAtRisk95),
      tone: "text-data-down",
      explanation:
        l("Value at Risk: la pérdida diaria que, según el historial, no debería superarse en 95 de cada 100 días. El 5% de días restante puede ser peor — no es un límite absoluto.", "The daily loss that, historically, was not exceeded on 95 of every 100 days. It is not an absolute limit."),
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-4 sm:grid-cols-5">
      {items.map((item) => (
        <div key={item.label}>
          <div className="flex items-center gap-1.5">
            <p className="text-xs text-text-muted">{item.label}</p>
            <InfoModal title={item.label}>{item.explanation}</InfoModal>
          </div>
          <p className={`mt-1 font-data text-lg font-semibold ${item.tone}`}>
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}
