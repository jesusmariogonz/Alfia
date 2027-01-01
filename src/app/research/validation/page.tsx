import Link from "next/link";
import { getEvidence, byEvidence, DIRECTION_NAME, type Item } from "@/lib/aqr/ui/evidence";
import { getSeries } from "@/lib/aqr/ui/series";
import { TIERS } from "@/lib/aqr/ui/tiers";
import { alinear, bootstrapSharpe, estabilidad, pboCscv } from "@/lib/aqr/engine/sobreajuste";
import { detailHref, EmptyState, ErrorState, Kpi, PageHeader, SectionTitle, SimulatedTag } from "@/components/aqr/ui";
import { TierBadge } from "@/components/aqr/evidence-ui";
import { dsrText, walkForwardConsistency } from "@/lib/aqr/ui/model";
import { num, pct, signed } from "@/lib/aqr/ui/format";
import type { ReturnSeries } from "@/lib/aqr/ui/stats";

export default async function ValidationPage() {
  const data = await getEvidence();
  if (!data) return <ErrorState />;
  const { items, outOfSample, totalCost } = data;
  const measured = items.filter((i) => i.metrics);
  const series = await getSeries(measured.filter((i) => i.resultId && i.hasSeries).map((i) => i.resultId!));

  // Only daily rules share a calendar; hourly series cannot be lined up with them.
  const daily = [...series.values()].filter((s) => new Set(s.dates.map((d) => d.slice(0, 10))).size === s.dates.length);
  const aligned = alinear(daily);
  const pbo = aligned ? pboCscv(aligned.matriz) : null;

  const candidates = items.filter((i) => i.tier >= 1).sort(byEvidence);
  const withBenchmark = measured.filter((i) => typeof i.metrics!.referencia?.exceso_sharpe === "number");
  const beating = withBenchmark.filter((i) => i.metrics!.referencia!.exceso_sharpe! > 0).length;
  const validated = items.filter((i) => i.status === "validated");
  const falsePositives = validated.filter((i) => i.tier < 2).length;
  const robust = items.filter((i) => i.tier >= 3).length;
  const directions = new Set(items.filter((i) => i.tier >= 2).map((i) => i.direction)).size;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Validation" intro="How far the evidence goes for each result. These checks add information; they do not rewrite any recorded verdict." actions={<SimulatedTag />} />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3" aria-label="Laboratory indicators">
        <Kpi label="Held up out of sample" value={outOfSample.tested ? `${outOfSample.held} of ${outOfSample.tested}` : "—"} context="Independent confirmations" />
        <Kpi label="Cost per robust discovery" value={robust && totalCost ? `$${(totalCost / robust).toFixed(2)}` : "—"} context={totalCost === null ? "Cost record unavailable" : `$${totalCost.toFixed(2)} recorded, ${robust} robust`} />
        <Kpi label="Beat buy and hold" value={withBenchmark.length ? `${Math.round((beating / withBenchmark.length) * 100)}%` : "—"} context={`${beating} of ${withBenchmark.length}, net of costs`} />
        <Kpi label="Validated but not defensible" value={validated.length ? `${falsePositives} of ${validated.length}` : "—"} tone={falsePositives ? "warn" : undefined} context="Likely false positives" />
        <Kpi label="Families with a defensible result" value={directions} context="Diversity of discoveries" />
        <Kpi label="Probability of overfitting" value={pbo ? `${Math.round(pbo.pbo * 100)}%` : "—"} tone={pbo && pbo.pbo >= 0.5 ? "warn" : undefined} context={pbo ? `Picking the lab's best, ${pbo.estrategias} rules` : "Not enough common history"} />
      </section>

      {pbo && aligned && (
        <p className="-mt-5 max-w-2xl text-xs text-text-muted">
          Probability of backtest overfitting (CSCV): across {pbo.particiones} splits of {aligned.desde} to {aligned.hasta}, how often the rule
          with the best Sharpe in one half ranked below the median in the other. It measures choosing among all the lab&apos;s daily rules, not
          one strategy.
        </p>
      )}

      <section>
        <SectionTitle hint="Validated and mixed results, strongest evidence first.">Evidence by strategy</SectionTitle>
        {candidates.length === 0 ? (
          <EmptyState title="No result has reached the first tier" />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {candidates.map((i) => (
              <Dimensions key={i.code} item={i} series={i.resultId ? series.get(i.resultId) : undefined} />
            ))}
          </div>
        )}
      </section>

      <section className="panel max-w-2xl p-5">
        <SectionTitle>What each tier means</SectionTitle>
        <dl className="flex flex-col gap-3 text-sm">
          {TIERS.map((t) => (
            <div key={t.tier}>
              <dt className="font-semibold text-text">{t.label}</dt>
              <dd className="text-xs text-text-muted">{t.rule}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-text-muted">
          Not measured yet: capacity (how much capital the rule can take), stability across single assets, and overfitting probability per
          strategy. The stored results do not contain what those need.
        </p>
      </section>
    </div>
  );
}

function Dimensions({ item, series }: { item: Item; series?: ReturnSeries }) {
  const m = item.metrics!;
  const wf = walkForwardConsistency(m);
  const boot = series ? bootstrapSharpe(series.strategy) : null;
  const stable = series ? estabilidad(series.dates, series.strategy, series.benchmark) : null;
  const oos = item.confirmations.length ? (item.confirmations.includes("NO_SE_SOSTIENE") ? "Did not hold" : item.confirmations.includes("SE_SOSTIENE") ? "Held" : "No data") : "Not run";
  const rows: [string, string][] = [
    ["Deflated Sharpe", dsrText(m)],
    ["Placebo p-value", num(m.placebo_p_valor, 3)],
    ["Walk-forward", wf ? `${wf.same} of ${wf.total} blocks` : "—"],
    ["Net Sharpe", num(m.sharpe_sin_ajustar)],
    ["Bootstrap 95% range", boot ? `${boot.bajo.toFixed(2)} to ${boot.alto.toFixed(2)}` : "—"],
    ["Alpha vs benchmark", pct(m.referencia?.alfa_anualizada)],
    ["Excess Sharpe", signed(m.referencia?.exceso_sharpe)],
    ["Calm / turbulent market", stable?.calma != null && stable.agitado != null ? `${stable.calma.toFixed(2)} / ${stable.agitado.toFixed(2)}` : "—"],
    ["Positive years", stable ? `${stable.aniosPositivos} of ${stable.anios}` : "—"],
    ["Out of sample", oos],
  ];
  return (
    <article className="panel min-w-0 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={detailHref(item.code)} className="font-data text-xs text-primary hover:underline">
          {item.code}
        </Link>
        <TierBadge tier={item.tier} />
      </div>
      <p className="mt-1.5 line-clamp-2 text-sm font-semibold text-text">{item.name}</p>
      <p className="text-xs text-text-muted">{DIRECTION_NAME[item.direction]}</p>
      <dl className="mt-3 flex flex-col gap-1 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-text-muted">{label}</dt>
            <dd className="text-right font-data text-text">{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
