import Link from "next/link";
import { getEvidence, type Card, type Source } from "@/lib/aqr/ui/evidence";
import { detailHref, EmptyState, ErrorState, PageHeader } from "@/components/aqr/ui";
import { date } from "@/lib/aqr/ui/format";

const FIELDS: [keyof Card, string][] = [
  ["autores", "Authors"],
  ["anio", "Year"],
  ["metodologia", "Method"],
  ["mercado_probado", "Tested on"],
  ["limitaciones", "Limitations"],
  ["replicacion", "Independent replication"],
  ["variable_explicativa", "Predictor"],
  ["adaptacion", "How AQR adapts it"],
  ["diferencias", "Differences from earlier tests"],
  ["en_contra", "Case against"],
];

const LIMIT = 80;

export default async function EvidencePage() {
  const data = await getEvidence();
  if (!data) return <ErrorState />;
  const { sources, items } = data;
  const cards = new Map(items.map((i) => [i.id, i.card]));
  const used = sources.filter((s) => s.hipotesis_id);
  // The ones that became a hypothesis first, then the most recent.
  const shown = [...used, ...sources.filter((s) => !s.hipotesis_id)].slice(0, LIMIT);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Evidence library"
        intro={`${sources.length} sources reviewed, ${used.length} turned into a hypothesis. Each links to the original.`}
      />
      {shown.length === 0 ? (
        <EmptyState title="No sources reviewed yet" />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((s) => (
            <SourceRow key={s.id} s={s} card={s.hipotesis_id ? cards.get(s.hipotesis_id) ?? null : null} />
          ))}
        </ul>
      )}
      {sources.length > shown.length && <p className="text-xs text-text-muted">Showing {shown.length} of {sources.length}.</p>}
      <p className="max-w-2xl text-xs text-text-muted">
        Authors, year and replication appear only when the catalogue or the abstract states them. AQR does not search for replications on its
        own yet, so a blank there means unknown, not absent.
      </p>
    </div>
  );
}

function SourceRow({ s, card }: { s: Source; card: Card | null }) {
  const catalogue = s.licencia?.split(" — ")[0] ?? s.tipo;
  return (
    <li className="panel min-w-0 p-4">
      <p className="text-sm font-semibold text-text">
        {s.url?.startsWith("http") ? (
          <a href={s.url} target="_blank" rel="noreferrer noopener" className="hover:underline">
            {s.titulo}
          </a>
        ) : (
          s.titulo
        )}
      </p>
      <p className="mt-1 text-xs text-text-muted">
        {catalogue} · {date(s.created_at)}
        {s.puntaje !== null && ` · screener ${s.puntaje}/10`}
      </p>
      <p className="mt-1 text-xs">
        {s.hipotesis_codigo ? (
          <Link href={detailHref(s.hipotesis_codigo)} className="font-medium text-data-up hover:underline">
            Became {s.hipotesis_codigo}
          </Link>
        ) : (
          <span className="text-text-muted">{s.viable === false ? "Not testable" : "Not reviewed yet"}</span>
        )}
      </p>
      {(card || (s.viable === false && s.viable_razon)) && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-medium text-primary">{card ? "Evidence card" : "Why it was set aside"}</summary>
          {card ? (
            <dl className="mt-2 flex flex-col gap-2 text-xs">
              {FIELDS.map(([key, label]) => (
                <div key={key}>
                  <dt className="text-text-muted">{label}</dt>
                  <dd className="text-text">{(card[key] as string | null) ?? "Not stated"}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-2 text-xs text-text-muted">{s.viable_razon}</p>
          )}
        </details>
      )}
    </li>
  );
}
