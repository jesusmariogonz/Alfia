import Link from "next/link";
import { getEvidence } from "@/lib/aqr/ui/evidence";
import { ActionLink, detailHref, EmptyState, ErrorState, PageHeader, SectionTitle } from "@/components/aqr/ui";
import { date } from "@/lib/aqr/ui/format";

export default async function LearningPage() {
  const data = await getEvidence();
  if (!data) return <ErrorState />;
  const { lessons, lab } = data;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Learning"
        intro="What the rejected and mixed experiments have in common. DECIDE reads these before recommending the next search."
        actions={<ActionLink href="/research/intelligence">All findings</ActionLink>}
      />
      <section>
        <SectionTitle hint="One experiment can fail for several reasons.">Why ideas fail</SectionTitle>
        {lessons.length === 0 ? (
          <EmptyState title="No rejected or mixed result yet" />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {lessons.map((l) => (
              <article key={l.id} className="panel p-4">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="font-display text-sm font-semibold text-text">{l.titulo}</span>
                  <span className="shrink-0 font-data text-sm text-gold">
                    {l.casos} of {l.de}
                  </span>
                </p>
                {l.masEn && (
                  <p className="mt-1 text-xs text-text-muted">
                    Most in {l.masEn.nombre} ({l.masEn.casos}).
                  </p>
                )}
                <p className="mt-2 text-xs text-text">{l.consejo}</p>
              </article>
            ))}
          </div>
        )}
        <p className="mt-3 max-w-2xl text-xs text-text-muted">
          Counted from original backtests only. Out-of-sample confirmations are kept out, so they stay a clean test.
        </p>
      </section>

      <section className="panel p-5">
        <SectionTitle>Latest notes from the lab</SectionTitle>
        {lab.notes.length === 0 ? (
          <p className="text-sm text-text-muted">No notes yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {lab.notes.slice(0, 15).map((n) => (
              <li key={n.id} className="py-2.5">
                <p className="line-clamp-4 text-xs leading-relaxed text-text">{n.contenido}</p>
                <p className="mt-1 text-[11px] text-text-muted">
                  {date(n.created_at)}
                  {n.hipotesis_codigo && (
                    <>
                      {" · "}
                      <Link href={detailHref(n.hipotesis_codigo)} className="text-primary hover:underline">
                        {n.hipotesis_codigo}
                      </Link>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
