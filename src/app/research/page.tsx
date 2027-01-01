import Link from "next/link";
import { getEvidence, funnel, byEvidence } from "@/lib/aqr/ui/evidence";
import { getSeries } from "@/lib/aqr/ui/series";
import { activityOf, bestDocumented, dsrText, dsrWasOverstated, universeLabel, type Research } from "@/lib/aqr/ui/model";
import { equity } from "@/lib/aqr/ui/stats";
import { date, num, pct, plural, signed } from "@/lib/aqr/ui/format";
import { ActionLink, detailHref, EmptyState, ErrorState, PageHeader, SectionTitle, SimulatedTag, StatusBadge } from "@/components/aqr/ui";
import { Allocation, Candidate, DirectionState, FunnelBars } from "@/components/aqr/evidence-ui";
import { ActivityFeed } from "@/components/aqr/activity";
import { DivergingBars } from "@/components/aqr/charts/bars";
import { LineChart } from "@/components/aqr/charts/line-chart";

export default async function CommandCenterPage() {
  const data = await getEvidence();
  if (!data) return <ErrorState />;
  const { items, map, allocation } = data;
  const { research, paused, decisions, results } = data.lab;

  const backtested = research.filter((r) => r.metrics);
  const overstated = research.filter((r) => r.status === "validated" && dsrWasOverstated(r.metrics)).length;
  const waiting = research.filter((r) => r.status === "pending" || r.status === "failed").length;
  const running = research.filter((r) => r.status === "running").length;
  const runs = results.filter((r) => r.proveedor !== "mock").length;
  const decision = decisions[0];
  const open = map
    .filter((d) => d.id !== "other" && d.estado !== "Saturation risk")
    .sort((a, b) => a.probadas - b.probadas)
    .slice(0, 3);
  const crowded = map.filter((d) => d.estado === "Saturation risk");
  const candidates = items.filter((i) => i.tier >= 1).sort(byEvidence).slice(0, 3);
  const best = bestDocumented(research);
  const series = best?.resultId && best.hasSeries ? (await getSeries([best.resultId])).get(best.resultId) : undefined;
  const feed = activityOf(research, decisions, 8);
  const versus = backtested
    .filter((r) => (r.status === "validated" || r.status === "mixed") && typeof r.metrics?.referencia?.exceso_sharpe === "number")
    .sort((a, b) => b.metrics!.referencia!.exceso_sharpe! - a.metrics!.referencia!.exceso_sharpe!)
    .slice(0, 8);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Command Center"
        eyebrow={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${paused === false ? "aqr-live bg-data-up" : "bg-gold"}`} />
              {paused === false ? "Research is active" : paused ? "Research is paused" : "Engine status unavailable"}
            </span>
            {feed[0] && <span>Last activity {date(feed[0].at)}</span>}
          </span>
        }
        actions={
          <>
            <ActionLink href="/research/control" primary>
              Run a cycle
            </ActionLink>
            <ActionLink href="/research/discovery">Find opportunities</ActionLink>
          </>
        }
      />

      <section className="panel aqr-enter p-5" aria-labelledby="q-now">
        <h2 id="q-now" className="font-display text-lg font-semibold text-text">
          What are we researching?
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-text">{decision ? decision.siguiente_paso : "DECIDE has not recommended a direction yet."}</p>
        <p className="mt-1 text-xs text-text-muted">
          {running > 0 ? `${plural(running, "backtest")} running now. ` : ""}
          {plural(waiting, "hypothesis", "hypotheses")} waiting for a result · {plural(runs, "backtest run")} so far.
        </p>
        <div className="mt-4 max-w-2xl border-t border-border pt-4">
          <Allocation plan={allocation} />
        </div>
      </section>

      <section aria-labelledby="q-where">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="q-where" className="font-display text-lg font-semibold text-text">
            Where are the best opportunities?
          </h2>
          <Link href="/research/map" className="text-xs text-green-bright hover:underline">
            Research map
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {open.map((d) => (
            <div key={d.id} className="panel p-4">
              <p className="font-display text-sm font-semibold text-text">{d.nombre}</p>
              <DirectionState state={d.estado} data={d.datos} />
              <p className="mt-2 font-data text-xs text-text">
                {d.probadas} tested · {d.defendibles} defensible
              </p>
            </div>
          ))}
        </div>
        {crowded.length > 0 && (
          <p className="mt-2 text-xs text-gold">
            Avoid more variations for now: {crowded.map((d) => d.nombre).join(", ")}.
          </p>
        )}
      </section>

      <section aria-labelledby="q-evidence">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="q-evidence" className="font-display text-lg font-semibold text-text">
            What evidence is there that it works?
          </h2>
          <Link href="/research/validation" className="text-xs text-green-bright hover:underline">
            Validation
          </Link>
        </div>
        <div className="panel max-w-2xl p-5">
          <FunnelBars steps={funnel(items)} />
          {overstated > 0 && (
            <p className="mt-3 text-xs text-gold">
              {overstated} validated results passed on an earlier deflated Sharpe that overstated the evidence. Recorded verdicts have not been
              rewritten.
            </p>
          )}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {candidates.map((i) => (
            <Candidate key={i.code} item={i} />
          ))}
        </div>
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

      <section className="panel p-5">
        <SectionTitle>Recent activity</SectionTitle>
        <ActivityFeed items={feed} />
      </section>
    </div>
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
