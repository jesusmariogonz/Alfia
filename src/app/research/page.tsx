import Link from "next/link";
import { getLab } from "@/lib/aqr/ui/data";
import { getSeries } from "@/lib/aqr/ui/series";
import { activityOf, bestDocumented, countByStatus, dsrText, dsrWasOverstated, universeLabel, type Research } from "@/lib/aqr/ui/model";
import { equity } from "@/lib/aqr/ui/stats";
import { date, num, pct, plural, signed } from "@/lib/aqr/ui/format";
import {
  ActionLink,
  detailHref,
  EmptyState,
  ErrorState,
  Kpi,
  PageHeader,
  ResearchCard,
  SectionTitle,
  SimulatedTag,
  StatusBadge,
} from "@/components/aqr/ui";
import { ActivityFeed } from "@/components/aqr/activity";
import { DivergingBars } from "@/components/aqr/charts/bars";
import { LineChart } from "@/components/aqr/charts/line-chart";

export default async function OverviewPage() {
  const lab = await getLab();
  if (!lab) return <ErrorState />;
  const { research, paused, decisions } = lab;
  const counts = countByStatus(research);
  const overstated = research.filter((r) => r.status === "validated" && dsrWasOverstated(r.metrics)).length;
  const backtested = research.filter((r) => r.metrics);
  const designed = research.filter((r) => r.experiments > 0);
  const runs = lab.results.filter((r) => r.proveedor !== "mock").length;
  const best = bestDocumented(research);
  const series = best?.resultId && best.hasSeries ? (await getSeries([best.resultId])).get(best.resultId) : undefined;
  const feed = activityOf(research, decisions, 8);
  const latestResult = [...backtested].sort((a, b) => (b.resultDate ?? "").localeCompare(a.resultDate ?? ""))[0];
  const discoveries = backtested
    .filter((r) => r.status === "validated" || r.status === "mixed")
    .sort((a, b) => (b.resultDate ?? "").localeCompare(a.resultDate ?? ""))
    .slice(0, 3);
  const versus = backtested
    .filter((r) => (r.status === "validated" || r.status === "mixed") && typeof r.metrics?.referencia?.exceso_sharpe === "number")
    .sort((a, b) => b.metrics!.referencia!.exceso_sharpe! - a.metrics!.referencia!.exceso_sharpe!)
    .slice(0, 8);
  const beating = backtested.filter((r) => (r.metrics?.referencia?.exceso_sharpe ?? 0) > 0);
  const measured = backtested.filter((r) => typeof r.metrics?.referencia?.exceso_sharpe === "number").length;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Laboratory overview"
        eyebrow={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${paused === false ? "aqr-live bg-data-up" : "bg-gold"}`} />
              {paused === false ? "Autonomous research is active" : paused ? "Autonomous research is paused" : "Engine status unavailable"}
            </span>
            {feed[0] && <span>Last activity {date(feed[0].at)}</span>}
          </span>
        }
        actions={
          <>
            <ActionLink href="/research/lab" primary>
              Explore results
            </ActionLink>
            <ActionLink href="/research/performance">Compare strategies</ActionLink>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Hypotheses" value={research.length} context="Registered" href="/research/lab" />
        <Kpi label="Backtested" value={backtested.length} context={plural(runs, "backtest run")} href="/research/strategies" />
        <Kpi label="Validated" value={counts.validated} tone={counts.validated ? "up" : undefined} context={overstated ? `${overstated} would not pass today` : "Passed their profile"} href="/research/lab?status=validated" />
        <Kpi label="Rejected" value={counts.rejected} context="Measured, did not hold up" href="/research/lab?status=rejected" />
        <Kpi label="Mixed or inconclusive" value={counts.mixed + counts.inconclusive} tone={counts.mixed ? "warn" : undefined} context="Not a validated edge" href="/research/lab?status=mixed" />
        <Kpi label="Running now" value={counts.running} context={`${counts.pending} pending · ${counts.failed} failed`} href="/research/lab?status=pending" />
      </div>

      <section className="panel aqr-enter p-5 md:p-6" aria-labelledby="lab-intelligence">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="lab-intelligence" className="font-display text-base font-semibold text-text">
            Laboratory Intelligence
          </h2>
          <span className="text-[11px] text-text-muted">Written from the lab&apos;s records, no model-generated claims</span>
        </div>
        {research.length === 0 ? (
          <p className="mt-3 text-sm text-text-muted">The lab has no hypotheses yet. A research cycle creates the first ones.</p>
        ) : (
          <div className="mt-3 flex max-w-3xl flex-col gap-2 text-sm leading-relaxed text-text md:text-[15px]">
            <p>
              The lab has stated {plural(research.length, "hypothesis", "hypotheses")} and measured {backtested.length} of them on historical data.{" "}
              {counts.validated === 0 ? "None has passed validation yet" : `${counts.validated} passed validation`}, {counts.mixed} came out mixed and{" "}
              {counts.rejected} were rejected.
              {overstated > 0 &&
                ` ${overstated} of the validated ones passed on an earlier deflated Sharpe that overstated the evidence; corrected, they fall below 0.80. Recorded verdicts have not been rewritten.`}
            </p>
            {measured > 0 && (
              <p>
                {beating.length} of {measured} backtests with a benchmark had a higher Sharpe than buying and holding the same assets. Beating it in a
                backtest is not enough on its own: the result also has to survive the overfitting and placebo tests.
              </p>
            )}
            <p>
              {counts.running > 0
                ? `${plural(counts.running, "backtest")} running right now.`
                : counts.pending + counts.failed > 0
                  ? `${plural(counts.pending + counts.failed, "hypothesis", "hypotheses")} waiting for a result.`
                  : "Nothing is waiting in the queue."}{" "}
              {latestResult && (
                <>
                  The latest measured one is{" "}
                  <Link href={detailHref(latestResult.code)} className="text-green-bright underline-offset-2 hover:underline">
                    {latestResult.code}
                  </Link>{" "}
                  ({date(latestResult.resultDate)}).
                </>
              )}
            </p>
          </div>
        )}
        <Funnel
          steps={[
            { label: "Hypothesis", n: research.length },
            { label: "Experiment designed", n: designed.length },
            { label: "Backtested", n: backtested.length },
            { label: "Validated", n: counts.validated },
          ]}
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-5">
        <section className="panel min-w-0 p-5 xl:col-span-3">
          <SectionTitle hint="Highest deflated Sharpe among validated results; mixed ones only if none is validated.">
            Best documented result
          </SectionTitle>
          {best ? <Best r={best} series={series} /> : (
            <EmptyState title="No result has passed yet">Rejected and unclassified results are never shown as a best result.</EmptyState>
          )}
        </section>
        <section className="panel min-w-0 p-5 xl:col-span-2">
          <SectionTitle hint="Excess Sharpe over buy and hold, validated and mixed results (simulated).">Against the benchmark</SectionTitle>
          {versus.length ? (
            <DivergingBars rows={versus.map((r) => ({ key: r.code, label: r.code, sub: r.name, value: r.metrics!.referencia!.exceso_sharpe!, href: detailHref(r.code) }))} />
          ) : (
            <EmptyState title="Nothing to compare yet" />
          )}
        </section>
      </div>

      <section>
        <SectionTitle action={<Link href="/research/intelligence" className="text-xs text-green-bright hover:underline">All findings</Link>}>
          Latest discoveries
        </SectionTitle>
        {discoveries.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {discoveries.map((r) => (
              <ResearchCard key={r.code} r={r} />
            ))}
          </div>
        ) : (
          <EmptyState title="No validated or mixed results yet" />
        )}
      </section>

      <section className="panel p-5">
        <SectionTitle>Recent activity</SectionTitle>
        <ActivityFeed items={feed} />
      </section>
    </div>
  );
}

function Funnel({ steps }: { steps: { label: string; n: number }[] }) {
  const top = Math.max(steps[0].n, 1);
  return (
    <ol className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4 md:grid-cols-4">
      {steps.map((s) => (
        <li key={s.label}>
          <span className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-text-muted">{s.label}</span>
            <span className="font-data font-semibold text-text">{s.n}</span>
          </span>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-border">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${(s.n / top) * 100}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}

function Best({ r, series }: { r: Research; series?: { dates: string[]; strategy: number[]; benchmark: number[] } }) {
  const m = r.metrics!;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-data text-xs text-text-muted">{r.code}</span>
          <StatusBadge status={r.status} profile={r.passedProfile} />
          <SimulatedTag />
        </div>
        <p className="mt-2 font-display text-base font-semibold text-text">{r.name}</p>
        <p className="mt-1 text-xs text-text-muted">
          {r.family} · {universeLabel(r, 5)}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3 font-data sm:grid-cols-4">
        {[
          ["Sharpe", num(m.sharpe_sin_ajustar)],
          ["vs buy & hold", signed(m.referencia?.exceso_sharpe)],
          ["CAGR", pct(m.cagr)],
          ["Deflated Sharpe", dsrText(m)],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="font-body text-[11px] text-text-muted">{k}</dt>
            <dd className="text-lg font-semibold text-text">{v}</dd>
          </div>
        ))}
      </dl>
      {series && (
        <LineChart
          title="Cumulative return vs buy and hold"
          dates={series.dates}
          height={200}
          lines={[
            { name: "Strategy", color: "var(--series-1)", values: equity(series.strategy).map((v) => v - 1) },
            { name: "Buy & hold", color: "var(--series-2)", values: equity(series.benchmark).map((v) => v - 1) },
          ]}
        />
      )}
      <div>
        <ActionLink href={detailHref(r.code)}>Review the evidence</ActionLink>
      </div>
    </div>
  );
}
