import Link from "next/link";
import { getEvidence, DIRECTION_NAME } from "@/lib/aqr/ui/evidence";
import { detailHref, EmptyState, ErrorState, PageHeader, SectionTitle, StatusBadge } from "@/components/aqr/ui";
import { DirectionState, FunnelBars } from "@/components/aqr/evidence-ui";

const DIMENSIONS: [string, string, number][] = [
  ["evidencia", "Evidence", 20],
  ["plausibilidad", "Economic plausibility", 20],
  ["novedad", "Novelty", 15],
  ["benchmark", "Beats benchmark", 15],
  ["datos", "Data quality", 10],
  ["persistencia", "Persistence", 10],
  ["costos", "Survives costs", 10],
];

export default async function DiscoveryPage() {
  const data = await getEvidence();
  if (!data) return <ErrorState />;
  const { items, map } = data;
  const rank = { Unexplored: 0, "Barely explored": 1, Open: 2, "Well explored": 3, "Saturation risk": 4 } as const;
  const opportunities = map
    .filter((d) => d.id !== "other")
    .sort((a, b) => rank[a.estado as keyof typeof rank] - rank[b.estado as keyof typeof rank] || a.probadas - b.probadas);
  const scored = items.filter((i) => i.card?.puntaje != null).sort((a, b) => b.id - a.id).slice(0, 12);
  const backlog = items
    .filter((i) => i.status === "pending" || i.status === "failed")
    .sort((a, b) => (b.card?.puntaje ?? -1) - (a.card?.puntaje ?? -1) || a.id - b.id);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Discovery" intro="Where to look next, and what deserves an experiment before one is spent on it." />

      <section className="panel p-5" aria-label="Research pipeline">
        <SectionTitle>Research pipeline</SectionTitle>
        <FunnelBars
          steps={[
            { label: "Ideas registered", n: items.length },
            { label: "Experiment designed", n: items.filter((i) => i.experiments > 0).length },
            { label: "Backtested", n: items.filter((i) => i.metrics).length },
            { label: "Statistically defensible candidates", n: items.filter((i) => i.tier >= 2).length },
          ]}
        />
      </section>

      <section>
        <SectionTitle hint="Least explored first. A direction with partial data can only be tested in part.">Discovery opportunities</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {opportunities.map((d) => (
            <div key={d.id} className="panel p-4">
              <p className="font-display text-sm font-semibold text-text">{d.nombre}</p>
              <DirectionState state={d.estado} data={d.datos} />
              <p className="mt-2 font-data text-xs text-text">
                {d.probadas} tested · {d.defendibles} defensible
              </p>
              <p className="mt-1 text-xs text-text-muted">{d.nota}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle hint="Discovery Score orders research. A high score is a reason to test an idea, not a sign that it makes money.">
          Scored hypotheses
        </SectionTitle>
        {scored.length === 0 ? (
          <EmptyState title="No hypothesis has a score yet">
            New hypotheses are scored when they are written. Earlier ones were not scored and are not filled in after the fact.
          </EmptyState>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {scored.map((i) => (
              <article key={i.code} className="panel min-w-0 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={detailHref(i.code)} className="font-data text-xs text-primary hover:underline">
                      {i.code}
                    </Link>
                    <p className="mt-1 font-display text-sm font-semibold text-text">{i.name}</p>
                    <p className="mt-1 text-xs text-text-muted">{DIRECTION_NAME[i.direction]}</p>
                  </div>
                  <span className="text-right">
                    <span className="block font-data text-3xl font-semibold text-text">{i.card!.puntaje}</span>
                    <span className="text-[11px] text-text-muted">of 100</span>
                  </span>
                </div>
                <div className="mt-2">
                  <StatusBadge status={i.status} />
                </div>
                {i.card!.en_contra && (
                  <p className="mt-2 text-xs text-text">
                    <span className="font-semibold text-gold">Case against: </span>
                    {i.card!.en_contra}
                  </p>
                )}
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-medium text-primary">Score breakdown</summary>
                  <ul className="mt-2 flex flex-col gap-1 text-xs">
                    {DIMENSIONS.map(([key, label, weight]) => (
                      <li key={key} className="flex justify-between gap-2">
                        <span className="text-text-muted">
                          {label} ({weight}%)
                        </span>
                        <span className="font-data text-text">{i.card!.dimensiones[key] ?? "—"}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="panel p-5">
        <SectionTitle hint="Designed experiments run first. Among ideas not yet designed, the highest score goes first.">Waiting for a result</SectionTitle>
        {backlog.length === 0 ? (
          <p className="text-sm text-text-muted">Nothing is waiting.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {backlog.slice(0, 10).map((i) => (
              <li key={i.code} className="flex items-center justify-between gap-3 py-2 text-sm">
                <Link href={detailHref(i.code)} className="min-w-0 truncate text-text hover:underline">
                  <span className="font-data text-xs text-text-muted">{i.code}</span> {i.name}
                </Link>
                <span className="shrink-0 font-data text-xs text-text-muted">{i.card?.puntaje ?? "not scored"}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-text-muted">
          To suggest an idea of your own, paste it in the{" "}
          <Link href="/research/control" className="text-primary hover:underline">
            Control Center
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
