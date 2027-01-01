import { getServerLocale, getServerT } from "@/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { findAsset, getCloses, getIntradayCloses } from "@/lib/market-data";
import { computeRiskMetrics } from "@/lib/analytics/metrics";
import { computeAlfiaScore, scoreLabel } from "@/lib/analytics/score";
import { AssetChartPanel } from "@/components/analytics/asset-chart-panel";
import { QuoteStats } from "@/components/analytics/quote-stats";
import { PositionSizeCalculator } from "@/components/analytics/position-size-calculator";
import { RiskMetricsGrid } from "@/components/analytics/risk-metrics-grid";
import { WatchlistToggleButton } from "@/components/analytics/watchlist-toggle-button";
import { AssetNews } from "@/components/analytics/asset-news";
import { PositionForm } from "@/components/portfolio/position-form";
import { PositionLocked } from "@/components/portfolio/position-locked";
import { canOpenPositions, canUseChat } from "@/lib/plan";
import { Badge } from "@/components/ui/badge";
import { InfoModal } from "@/components/ui/info-modal";
import { Button } from "@/components/ui/button";
import { Disclaimer } from "@/components/ui/disclaimer";
import type { Profile } from "@/types/database";

export default async function ActivoPage({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const { symbol } = await params;
  const t = await getServerT();
  const en = (await getServerLocale()) === "en";
  const l = (es: string, ingles: string) => (en ? ingles : es);
  const asset = findAsset(symbol);
  if (!asset) notFound();

  const [closes, intraday] = await Promise.all([
    getCloses(asset.symbol),
    getIntradayCloses(asset.symbol),
  ]);
  if (!closes) notFound();
  const metrics = computeRiskMetrics(closes);
  const score = computeAlfiaScore(metrics);
  const last = closes[closes.length - 1].close;
  const prev = closes[closes.length - 2].close;
  const changePct = last / prev - 1;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: watchlistItem }, { data: profile }] = user
    ? await Promise.all([
        supabase
          .from("watchlist_items")
          .select("id, invested_usd")
          .eq("user_id", user.id)
          .eq("symbol", asset.symbol)
          .maybeSingle(),
        supabase.from("profiles").select("*").eq("id", user.id).single<Profile>(),
      ])
    : [{ data: null }, { data: null }];
  const canOpenPosition = canOpenPositions(profile?.plan ?? "free");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-data text-sm text-text-muted">{t(`sector.${asset.sector}`)}</p>
          <h1 className="font-display text-2xl font-semibold text-text">
            {asset.symbol} · {asset.name}
          </h1>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="font-data text-2xl font-semibold text-text">
              ${last.toLocaleString(en ? "en-US" : "es-MX")}
            </span>
            <span className={`font-data text-sm ${changePct >= 0 ? "text-data-up" : "text-data-down"}`}>
              {changePct >= 0 ? "+" : ""}
              {(changePct * 100).toFixed(2)}%
            </span>
            <Badge tone={score >= 65 ? "green" : score >= 40 ? "gold" : "neutral"}>
              Alfia Score {score} · {t(`scoreLabel.${scoreLabel(score)}`)}
            </Badge>
            <InfoModal title={l("¿Cómo se calcula el Alfia Score?", "How is the Alfia Score calculated?")}>
              {l("Combina cuatro métricas de los últimos 2 años en un solo número de 0 a 100, para comparar activos rápido: Sharpe ratio (40%), retorno anualizado (25%), volatilidad anualizada —a menor volatilidad, más puntos— (20%) y máximo drawdown —a menor caída, más puntos— (15%). No es una recomendación de compra ni venta, es un resumen de riesgo y desempeño histórico.", "Combines four metrics over the last 2 years into one 0-100 number: Sharpe ratio (40%), annualized return (25%), annualized volatility (20%) and max drawdown (15%). It is not a recommendation, just a summary of historical risk and performance.")}
            </InfoModal>
          </div>
        </div>
        {user ? (
          <WatchlistToggleButton
            symbol={asset.symbol}
            initialInWatchlist={Boolean(watchlistItem)}
          />
        ) : (
          <Link href="/registro">
            <Button variant="secondary">{l("Regístrate para seguir este activo", "Sign up to follow this asset")}</Button>
          </Link>
        )}
      </div>

      <AssetChartPanel
        symbol={asset.symbol}
        candles={closes}
        intraday={intraday}
        plan={profile?.plan ?? "free"}
      />

      <QuoteStats closes={closes} />

      {watchlistItem?.invested_usd ? (
        <PositionSizeCalculator currentPrice={last} />
      ) : (
        <div className="p-5">
          <p className="text-sm text-text-muted">
            {l(`La calculadora de tamaño de posición aparece aquí una vez que abras una posición real en ${asset.symbol}. ¿Quieres practicar antes?`, `The position size calculator appears here once you open a real position in ${asset.symbol}. Want to practice first?`)}{" "}
            <Link href="/cartera-demo" className="text-green-bright hover:underline">
              {l("Prueba la cartera demo →", "Try the demo portfolio →")}
            </Link>
          </p>
        </div>
      )}

      <AssetNews symbol={asset.symbol} name={asset.name} />

      <div>
        <h2 className="font-display text-lg font-medium text-text">
          {l("Métricas de riesgo (2 años)", "Risk metrics (2 years)")}
        </h2>
        <div className="mt-4">
          <RiskMetricsGrid metrics={metrics} />
        </div>
        <Disclaimer className="mt-3" />
      </div>

      <div id="abrir-posicion" className="grid grid-cols-1 divide-y divide-border border-t border-border md:grid-cols-2 md:divide-x md:divide-y-0">
        {!user ? (
          <div className="py-5 md:pr-6">
            <p className="text-sm font-medium text-text">{l("Abrir posición", "Open position")}</p>
            <p className="mt-1 text-xs text-text-muted">
              {l("Crea una cuenta gratis para registrar cuánto tienes invertido y reunirlo en Mi Portafolio.", "Create a free account to record what you have invested and track it in My Portfolio.")}
            </p>
            <Link href="/registro" className="mt-3 inline-block">
              <Button variant="secondary">{l("Crear cuenta gratis", "Create free account")}</Button>
            </Link>
          </div>
        ) : canOpenPosition ? (
          <PositionForm
            symbol={asset.symbol}
            initialInvestedUsd={watchlistItem?.invested_usd ?? null}
          />
        ) : (
          <PositionLocked />
        )}
        <div className="py-5 md:pl-6">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-text">
              {l("Simulaciones, comparaciones y recomendaciones", "Simulations, comparisons and recommendations")}
            </p>
            <Badge tone="gold">Pro</Badge>
          </div>
          <p className="mt-1 text-xs text-text-muted">
            {l(`Pregúntale al chat de Alfia (solo plan Pro), por ejemplo “simula invertir $10,000 en ${asset.symbol} a 1 año”.`, `Ask the Alfia chat (Pro plan only), for example “simulate investing $10,000 in ${asset.symbol} for 1 year”.`)}
          </p>
          <Link
            href={canUseChat(profile?.plan ?? "free") ? "/chat" : "/creditos"}
            className="mt-3 inline-block"
          >
            <Button variant="secondary">
              {canUseChat(profile?.plan ?? "free") ? l("Ir al chat", "Go to chat") : l("Ver planes", "See plans")}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
