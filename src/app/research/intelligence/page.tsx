import { getLab, isPublicNote } from "@/lib/aqr/ui/data";
import { enDeep } from "@/lib/i18n/aqr-en";
import { listFilasMemoria, listLearningRecords } from "@/lib/aqr/db";
import { construirMemoria } from "@/lib/aqr/engine/memoria";
import { activityOf, dsrOf, FAMILY_LABEL } from "@/lib/aqr/ui/model";
import { buildAnswers } from "@/lib/aqr/ui/answers";
import { date, dateTime } from "@/lib/aqr/ui/format";
import { EmptyState, ErrorState, PageHeader, ResearchCard, SectionTitle } from "@/components/aqr/ui";
import { ActivityFeed } from "@/components/aqr/activity";
import { AskLab } from "@/components/aqr/ask-lab";
import { ProposeHypothesis } from "@/components/aqr/propose-hypothesis";
import { createClient } from "@/lib/supabase/server";
import { isOwner } from "@/lib/aqr/owner";

const NOTE_LABEL: Record<string, { label: string; tone: string }> = {
  hallazgo_positivo: { label: "Positive finding", tone: "text-data-up" },
  hallazgo_negativo: { label: "Negative finding", tone: "text-data-down" },
  sesgo_detectado: { label: "Bias detected", tone: "text-gold" },
};

export default async function IntelligencePage() {
  const lab = await getLab();
  if (!lab) return <ErrorState />;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const owner = isOwner(user?.email);

  const [rows, records] = await Promise.all([
    listFilasMemoria().catch(() => null),
    listLearningRecords(300).catch(() => []),
  ]);
  const memory = rows ? construirMemoria(rows) : null;
  const findings = enDeep((records as unknown as { id: number; tipo: string; contenido: string; hipotesis_codigo: string | null; created_at: Date }[])
    .filter((n) => NOTE_LABEL[n.tipo] && isPublicNote(n))
    .slice(0, 8));
  const { questions, rejected } = buildAnswers(lab);
  const promising = lab.research
    .filter((r) => r.status === "mixed" || (r.status === "validated" && r.passedProfile === "DISCOVERY"))
    .sort((a, b) => (dsrOf(b.metrics) ?? -1) - (dsrOf(a.metrics) ?? -1))
    .slice(0, 6);
  const recentRejected = lab.research
    .filter((r) => r.status === "rejected")
    .sort((a, b) => (b.resultDate ?? "").localeCompare(a.resultDate ?? ""))
    .slice(0, 3);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Intelligence" intro="What the lab has learned, what looks worth pursuing and what it plans next." />

      <section className="panel aqr-enter p-5">
        <SectionTitle hint="Answers are assembled from stored records and cite their source. Free-form chat is not connected to the research database.">
          Ask the lab
        </SectionTitle>
        <AskLab questions={questions} rejected={rejected} />
        {owner && <ProposeHypothesis />}
      </section>

      <section>
        <SectionTitle hint="Mixed results, and validations that so far only cleared the discovery filter.">Promising, not yet confirmed</SectionTitle>
        {promising.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {promising.map((r) => (
              <ResearchCard key={r.code} r={r} />
            ))}
          </div>
        ) : (
          <EmptyState title="Nothing in this group" />
        )}
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="panel min-w-0 p-5">
          <SectionTitle>Research recommendations</SectionTitle>
          {lab.decisions.length ? (
            <ul className="divide-y divide-border">
              {lab.decisions.slice(0, 5).map((d) => (
                <li key={d.id} className="py-3 first:pt-0">
                  <p className="text-sm text-text">{d.siguiente_paso}</p>
                  <p className="mt-1 text-xs leading-relaxed text-text-muted">{d.razon}</p>
                  <p className="mt-1 text-[11px] text-text-muted">
                    {date(d.created_at)}
                    {d.busqueda_especifica ? ` · search: ${d.busqueda_especifica}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No decisions recorded yet" />
          )}
        </section>

        <section className="panel min-w-0 p-5">
          <SectionTitle hint="One row per hypothesis, measured in parallel; it changes no verdict.">Patterns by family</SectionTitle>
          {memory && memory.familias.length ? (
            <ul className="flex flex-col gap-3">
              {memory.familias.map((f) => (
                <li key={String(f.familia)}>
                  <p className="flex justify-between gap-3 text-xs">
                    <span className="text-text">{FAMILY_LABEL[String(f.familia)] ?? String(f.familia)}</span>
                    <span className="font-data text-text-muted">
                      {f.exitos} of {f.n} · 95% range {Math.round((f.bajo ?? 0) * 100)}–{Math.round((f.alto ?? 0) * 100)}%
                    </span>
                  </p>
                  <span className="relative mt-1.5 block h-2 rounded-full bg-border" aria-hidden>
                    <span className="absolute h-2 rounded-full bg-primary/40" style={{ left: `${(f.bajo ?? 0) * 100}%`, width: `${((f.alto ?? 0) - (f.bajo ?? 0)) * 100}%` }} />
                    <span className="absolute top-[-2px] h-3 w-1 rounded bg-primary" style={{ left: `calc(${(f.tasa ?? 0) * 100}% - 2px)` }} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Not enough results to compare families" />
          )}
        </section>

        <section className="panel min-w-0 p-5">
          <SectionTitle>Rejected recently</SectionTitle>
          {recentRejected.length ? (
            <div className="flex flex-col gap-3">
              {recentRejected.map((r) => (
                <ResearchCard key={r.code} r={r} />
              ))}
            </div>
          ) : (
            <EmptyState title="No rejections yet" />
          )}
        </section>

        <section className="panel min-w-0 p-5">
          <SectionTitle>Recent activity</SectionTitle>
          <ActivityFeed items={activityOf(lab.research, lab.decisions, 14)} />
        </section>
      </div>

      {findings.length > 0 && (
        <section className="panel min-w-0 p-5">
          <SectionTitle>Recorded findings</SectionTitle>
          <ul className="divide-y divide-border">
            {findings.map((n) => (
              <li key={n.id} className="py-3 first:pt-0">
                <p className="flex flex-wrap gap-2 text-[11px]">
                  <span className={`font-semibold ${NOTE_LABEL[n.tipo].tone}`}>{NOTE_LABEL[n.tipo].label}</span>
                  {n.hipotesis_codigo && <span className="font-data text-text-muted">{n.hipotesis_codigo}</span>}
                  <span className="text-text-muted">{dateTime(n.created_at)}</span>
                </p>
                <p className="mt-1 text-sm text-text">{n.contenido}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
