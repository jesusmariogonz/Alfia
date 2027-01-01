import Link from "next/link";
import { getEvidence } from "@/lib/aqr/ui/evidence";
import { detailHref, ErrorState, PageHeader, SectionTitle } from "@/components/aqr/ui";
import { Allocation, DirectionState, TierBadge } from "@/components/aqr/evidence-ui";

const percent = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

export default async function ResearchMapPage() {
  const data = await getEvidence();
  if (!data) return <ErrorState />;
  const { map, allocation, items } = data;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Research map" intro="Quantitative families instead of isolated ideas: what has been tried, how often it held up, and what is being overworked." />

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Families">
        {map.map((d) => {
          const own = items.filter((i) => i.direction === d.id);
          return (
            <article key={d.id} className="panel min-w-0 p-4">
              <h2 className="font-display text-sm font-semibold text-text">{d.nombre}</h2>
              <DirectionState state={d.estado} data={d.datos} />
              <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
                {[
                  ["Ideas", d.total],
                  ["Tested", d.probadas],
                  ["Defensible", d.defendibles],
                  ["Variants", d.variantes],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-md border border-border py-1.5">
                    <dt className="text-[10px] text-text-muted">{label}</dt>
                    <dd className="font-data text-base text-text">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-xs text-text-muted">
                Success rate after today&apos;s correction: <span className="font-data text-text">{percent(d.tasa.tasa)}</span>
                {d.tasa.tasa !== null && ` (95% range ${percent(d.tasa.bajo)} to ${percent(d.tasa.alto)})`}
              </p>
              <p className="mt-1 text-xs text-text-muted">{d.nota}</p>
              {own.length > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-medium text-primary">Hypotheses ({own.length})</summary>
                  <ul className="mt-2 flex max-h-64 flex-col gap-1.5 overflow-y-auto">
                    {[...own].sort((a, b) => b.tier - a.tier || b.id - a.id).map((i) => (
                      <li key={i.code} className="flex items-center justify-between gap-2 text-xs">
                        <Link href={detailHref(i.code)} className="min-w-0 truncate text-text hover:underline">
                          {i.code} {i.name}
                        </Link>
                        <TierBadge tier={i.tier} />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </article>
          );
        })}
      </section>

      <section className="panel max-w-2xl p-5">
        <SectionTitle>Research portfolio</SectionTitle>
        <Allocation plan={allocation} />
      </section>

      <p className="max-w-2xl text-xs text-text-muted">
        Families are assigned from the words of each hypothesis, so a few may sit in the wrong one. A family is flagged for saturation after
        ten tests without a defensible result, or four versions of the same line.
      </p>
    </div>
  );
}
