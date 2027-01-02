import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCloses } from "@/lib/market-data";
import { computeRiskMetrics, dailyReturns } from "@/lib/analytics/metrics";
import { computeAlfiaScore, scoreLabel } from "@/lib/analytics/score";
import { computeCovarianceMatrix } from "@/lib/analytics/covariance";
import { usdToMxn } from "@/lib/fx";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Disclaimer } from "@/components/ui/disclaimer";
import { InfoModal } from "@/components/ui/info-modal";
import { CorrelationMatrix } from "@/components/portfolio/correlation-matrix";
import { computeSignal, signalTone, signalRationale, SIGNAL_EN } from "@/lib/analytics/signal";
import type { WatchlistItem, Profile } from "@/types/database";

export default async function PortafolioPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user!.id)
    .single<Profile>();
  const preferMxn = profile?.currency_pref === "mxn";

  const { data: items } = await supabase
    .from("watchlist_items")
    .select("*")
    .eq("user_id", user!.id)
    .not("invested_usd", "is", null)
    .order("invested_usd", { ascending: false })
    .returns<WatchlistItem[]>();

  const positions = items ?? [];

  if (positions.length === 0) {
    return (
      <div>
        <h1 className="font-display text-2xl font-semibold text-text">My Portfolio</h1>
        <div className="mt-6 flex flex-col items-center gap-4 p-12 text-center">
          <p className="font-display text-lg font-medium text-text">
            You have no open positions yet
          </p>
          <p className="max-w-sm text-sm text-text-muted">
            Open an asset from the heatmap and enter how much you have invested. From
            then on, its whole analysis is gathered here.
          </p>
          <Link href="/#heatmap">
            <Button>Open the heatmap</Button>
          </Link>
        </div>
      </div>
    );
  }

  const filas = await Promise.all(
    positions.map(async (item) => {
      const closes = await getCloses(item.symbol);
      if (!closes) return null;
      const metrics = computeRiskMetrics(closes);
      const score = computeAlfiaScore(metrics);
      const last = closes[closes.length - 1].close;
      const prev = closes[closes.length - 2].close;
      const returns = dailyReturns(closes);
      const changePct = last / prev - 1;
      const signal = computeSignal({
        alfiaScore: score,
        annualizedReturn: metrics.annualizedReturn,
        changePct,
      });
      return {
        symbol: item.symbol,
        investedUsd: item.invested_usd!,
        price: last,
        changePct,
        metrics,
        score,
        returns,
        signal,
        rationale: signalRationale(signal, item.symbol),
      };
    }),
  );
  const rows = filas.filter((f) => f !== null);

  const totalUsd = rows.reduce((sum, r) => sum + r.investedUsd, 0);

  const buyMore = rows.filter((r) => r.signal === "Comprar más");
  const sell = rows.filter((r) => r.signal === "Vender");
  const strategyLines: string[] = [];
  if (sell.length > 0) {
    strategyLines.push(
      `${sell.map((r) => r.symbol).join(", ")} show${sell.length > 1 ? "" : "s"} a low score with a negative return. Check whether keeping that position still makes sense.`,
    );
  }
  if (buyMore.length > 0) {
    strategyLines.push(
      `${buyMore.map((r) => r.symbol).join(", ")} ha${buyMore.length > 1 ? "ve" : "s"} the strongest mix of score, return and momentum among your positions: the best place for additional capital.`,
    );
  }
  if (strategyLines.length === 0) {
    strategyLines.push(
      "None of your positions has a strong signal either way. For now, keep the current balance.",
    );
  }

  const { correlation } = computeCovarianceMatrix(
    rows.map((r) => r.symbol),
    rows.map((r) => r.returns),
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text">My Portfolio</h1>
          <p className="mt-1 text-sm text-text-muted">
            Prices refresh every minute · last load:{" "}
            {new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
          </p>
        </div>
        <div className="rounded-xl border border-gold/30 bg-gold/10 px-5 py-3">
          <p className="text-xs text-text-muted">Total value</p>
          <p className="font-data text-xl font-semibold text-gold">
            {preferMxn
              ? `$${usdToMxn(totalUsd).toLocaleString("en-US", { maximumFractionDigits: 0 })} MXN`
              : `$${totalUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} USD`}
          </p>
          <p className="font-data text-xs text-text-muted">
            {preferMxn
              ? `$${totalUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} USD`
              : `$${usdToMxn(totalUsd).toLocaleString("en-US", { maximumFractionDigits: 0 })} MXN`}
          </p>
        </div>
      </div>

      <div className="border-y border-border p-5">
        <p className="text-sm font-medium text-text">Suggested strategy for your positions</p>
        <div className="mt-2 flex flex-col gap-1.5 text-sm leading-relaxed text-text-muted">
          {strategyLines.map((line, i) => (
            <p key={i}>· {line}</p>
          ))}
        </div>
        <p className="mt-3 text-xs text-text-muted">
          Based on each position&apos;s Alfia Score, annualized return and daily momentum, not on a connection to your broker (eToro and most retail brokers offer no such integration). It is guidance, not investment advice.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-border text-text-muted">
              <th className="px-5 py-3 font-medium">Asset</th>
              <th className="px-5 py-3 font-medium text-right">Price</th>
              <th className="px-5 py-3 font-medium text-right">Invested</th>
              <th className="px-5 py-3 font-medium text-right">% of portfolio</th>
              <th className="px-5 py-3 font-medium text-right">Expected return</th>
              <th className="px-5 py-3 font-medium text-right">Volatilidad</th>
              <th className="px-5 py-3 font-medium text-right">Alfia Score</th>
              <th className="px-5 py-3 font-medium text-right">
                <span className="inline-flex items-center gap-1.5">
                  Signal
                  <InfoModal title="What is this signal?">
                    It is guidance, not investment advice. It combines each position&apos;s Alfia Score, annualized return and daily move to suggest whether it makes sense to buy more, hold, watch or sell.
                  </InfoModal>
                </span>
              </th>
              <th className="px-5 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.symbol} className="hover:bg-surface-2">
                <td className="px-5 py-3">
                  <Link href={`/activos/${row.symbol}`} className="font-data font-medium text-text hover:text-green-bright">
                    {row.symbol}
                  </Link>
                </td>
                <td className="px-5 py-3 text-right font-data">
                  <span className="text-text">${row.price.toLocaleString("en-US")}</span>
                  <span className={`ml-2 text-xs ${row.changePct >= 0 ? "text-data-up" : "text-data-down"}`}>
                    {row.changePct >= 0 ? "+" : ""}
                    {(row.changePct * 100).toFixed(2)}%
                  </span>
                </td>
                <td className="px-5 py-3 text-right font-data text-text">
                  {preferMxn
                    ? `$${usdToMxn(row.investedUsd).toLocaleString("en-US", { maximumFractionDigits: 0 })}`
                    : `$${row.investedUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}
                  <span className="ml-1 text-xs text-text-muted">
                    ({preferMxn
                      ? `$${row.investedUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} USD`
                      : `$${usdToMxn(row.investedUsd).toLocaleString("en-US", { maximumFractionDigits: 0 })} MXN`})
                  </span>
                </td>
                <td className="px-5 py-3 text-right font-data text-text">
                  {((row.investedUsd / totalUsd) * 100).toFixed(1)}%
                </td>
                <td className={`px-5 py-3 text-right font-data ${row.metrics.annualizedReturn >= 0 ? "text-data-up" : "text-data-down"}`}>
                  {(row.metrics.annualizedReturn * 100).toFixed(1)}%
                </td>
                <td className="px-5 py-3 text-right font-data text-text">
                  {(row.metrics.annualizedVolatility * 100).toFixed(1)}%
                </td>
                <td className="px-5 py-3 text-right">
                  <Badge tone={row.score >= 65 ? "green" : row.score >= 40 ? "gold" : "neutral"}>
                    {row.score} · {scoreLabel(row.score)}
                  </Badge>
                </td>
                <td className="px-5 py-3 text-right">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`text-xs font-semibold ${signalTone(row.signal)}`}>{SIGNAL_EN[row.signal]}</span>
                    <InfoModal title={`${row.symbol}: ${SIGNAL_EN[row.signal]}`} label="why?">
                      {row.rationale}
                    </InfoModal>
                  </span>
                </td>
                <td className="px-5 py-3 text-right">
                  <Link href={`/activos/${row.symbol}`} className="text-xs text-green-bright hover:underline">
                    See analysis →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length > 1 && (
        <div>
          <h2 className="font-display text-lg font-medium text-text">
            Correlation between your positions
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Close to 1 means they move together (less real diversification). Close to 0 or negative means they move differently (better diversification).
          </p>
          <div className="mt-4">
            <CorrelationMatrix symbols={rows.map((r) => r.symbol)} matrix={correlation} />
          </div>
        </div>
      )}

      <Disclaimer />
    </div>
  );
}
