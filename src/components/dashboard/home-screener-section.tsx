import Link from "next/link";
import { UNIVERSE, getCloses } from "@/lib/market-data";
import { computeRiskMetrics } from "@/lib/analytics/metrics";
import { computeAlfiaScore } from "@/lib/analytics/score";
import { ScreenerClient } from "@/components/analytics/screener-client";
import type { ScreenerRow } from "@/components/analytics/screener-table";
import { getServerT } from "@/i18n/server";

const SIMBOLOS_DESTACADOS = ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "SPY", "QQQ"];

/** Versión compacta del screener para el fondo del home -- Magníficas 7 y
 *  algunos más, con datos reales, igual que en jgonzalez.app/pulso-mercado. */
export async function HomeScreenerSection() {
  const t = await getServerT();
  const universe = UNIVERSE.filter((a) => SIMBOLOS_DESTACADOS.includes(a.symbol));

  const filas = await Promise.all(
    universe.map(async (asset): Promise<ScreenerRow | null> => {
      const closes = await getCloses(asset.symbol);
      if (!closes) return null;
      const metrics = computeRiskMetrics(closes);
      const last = closes[closes.length - 1].close;
      const prev = closes[closes.length - 2].close;

      return {
        symbol: asset.symbol,
        name: asset.name,
        sector: t(`sector.${asset.sector}`),
        assetClass: asset.assetClass,
        price: last,
        changePct: last / prev - 1,
        annualizedReturn: metrics.annualizedReturn,
        annualizedVolatility: metrics.annualizedVolatility,
        sharpeRatio: metrics.sharpeRatio,
        alfiaScore: computeAlfiaScore(metrics),
        sparkline: closes.slice(-60).map((c) => c.close),
        history: closes,
      };
    }),
  );
  const rows = filas.filter((f): f is ScreenerRow => f !== null);

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title font-display text-lg font-semibold text-text">
          {t("screener.magnificent7")}
        </h2>
        <Link href="/screener" className="text-sm font-medium text-green-bright hover:underline">
          {t("screener.viewFull")}
        </Link>
      </div>
      <div className="mt-4">
        <ScreenerClient rows={rows} plan="free" loggedIn={false} watchlistSymbols={[]} />
      </div>
    </section>
  );
}
