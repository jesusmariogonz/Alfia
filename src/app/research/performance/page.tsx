import Link from "next/link";
import { getLab } from "@/lib/aqr/ui/data";
import { getSeries } from "@/lib/aqr/ui/series";
import { bestDocumented, STATUS_LABEL } from "@/lib/aqr/ui/model";
import { date } from "@/lib/aqr/ui/format";
import { detailHref, EmptyState, ErrorState, PageHeader, SectionTitle, SimulatedTag, StatusBadge } from "@/components/aqr/ui";
import { MetricGrid } from "@/components/aqr/metric-grid";
import { StrategyPicker } from "@/components/aqr/strategy-picker";
import { BacktestExplorer } from "@/components/aqr/charts/backtest-explorer";
import { RiskReturn } from "@/components/aqr/charts/scatter";

export default async function PerformancePage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s = "" } = await searchParams;
  const lab = await getLab();
  if (!lab) return <ErrorState />;

  const measured = lab.research.filter((r) => r.metrics);
  const chartable = measured.filter((r) => r.hasSeries);
  const asked = s.split(",").map((c) => chartable.find((r) => r.code === c.trim())).filter((r) => r !== undefined);
  const fallback = bestDocumented(chartable) ?? chartable[0];
  const selected = asked.length ? [...new Set(asked)].slice(0, 3) : fallback ? [fallback] : [];
  const series = await getSeries(selected.map((r) => r.resultId!));
  const colors = ["var(--series-1)", "var(--series-3)", "var(--series-4)"];
  const items = selected.flatMap((r, i) => {
    const found = series.get(r.resultId!);
    return found ? [{ code: r.code, color: colors[i], periodsPerYear: r.metrics?.periodos_por_anio ?? 252, series: found }] : [];
  });

  const points = measured
    .filter((r) => typeof r.metrics?.vol_anualizada === "number" && typeof r.metrics?.cagr === "number")
    .map((r) => ({ code: r.code, name: r.name, status: r.status, vol: r.metrics!.vol_anualizada!, cagr: r.metrics!.cagr!, href: detailHref(r.code) }));

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Performance"
        intro="Quantitative analysis of backtested strategies. Every figure on this page is a historical simulation after modelled costs, not money that was traded."
        actions={<SimulatedTag />}
      />

      {selected.length === 0 ? (
        <EmptyState title="No daily return series yet">
          Curves need a backtest that stored its daily returns. Recorded figures are still listed under <Link href="/research/strategies" className="text-green-bright underline">Strategies</Link>.
        </EmptyState>
      ) : (
        <section className="flex flex-col gap-4">
          <StrategyPicker selected={selected.map((r) => r.code)} options={chartable.map((r) => ({ code: r.code, name: r.name, status: STATUS_LABEL[r.status] }))} />
          <ul className="flex flex-col gap-1">
            {selected.map((r) => (
              <li key={r.code} className="flex flex-wrap items-center gap-2 text-xs">
                <Link href={detailHref(r.code)} className="font-data text-green-bright hover:underline">
                  {r.code}
                </Link>
                <StatusBadge status={r.status} profile={r.passedProfile} />
                <span className="min-w-0 flex-1 truncate text-text">{r.name}</span>
                <span className="text-text-muted">backtest of {date(r.resultDate)}</span>
              </li>
            ))}
          </ul>
          {items.length ? (
            <BacktestExplorer key={items.map((i) => i.code).join()} items={items} />
          ) : (
            <EmptyState title="The stored series could not be read" />
          )}
        </section>
      )}

      {selected.length === 1 && (
        <section>
          <SectionTitle hint="Recorded by the engine over the whole tested period.">Key figures for {selected[0].code}</SectionTitle>
          <MetricGrid metrics={selected[0].metrics!} series={items[0]?.series ?? null} />
        </section>
      )}

      {points.length > 1 && (
        <section className="panel p-4">
          <RiskReturn points={points} />
        </section>
      )}

      <section className="panel p-5">
        <SectionTitle hint="Kept apart from backtests on purpose: these are not historical simulations.">Forward tracking</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/research/paper-trading" className="rounded-lg border border-border p-4 hover:border-primary">
            <span className="block text-sm font-semibold text-text">Paper trading (demo account)</span>
            <span className="mt-1 block text-xs text-text-muted">Proposals from validated strategies, each one needing human approval.</span>
          </Link>
          <Link href="/research/resumen-semanal" className="rounded-lg border border-border p-4 hover:border-primary">
            <span className="block text-sm font-semibold text-text">Weekly trading summary</span>
            <span className="mt-1 block text-xs text-text-muted">The algorithmic trading engine&apos;s account, reported separately from AQR research.</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
