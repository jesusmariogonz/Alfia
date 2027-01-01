import Link from "next/link";
import { getAqrPapers } from "@/lib/aqr/papers";

function fmtFecha(f: string): string {
  return new Date(f).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

export default function AqrPapersPage() {
  const papers = getAqrPapers();

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research/technical" className="hover:underline">Technical</Link> · Papers
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">AQR papers</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Method analyses AQR writes from its own history of hypotheses, experiments
        and verdicts. These are not summaries of outside papers (those live in each
        entry of{" "}
        <a
          href="https://github.com/jesusmariogonz/aqr-open-research"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          aqr-open-research
        </a>
        ). A weekly synthesis reads the whole pipeline history looking for
        patterns; each paper comes with its full description, the real results it
        found (if any) and a PDF.
      </p>

      {papers.length === 0 ? (
        <p className="mt-6 text-sm text-text-muted">No paper published yet.</p>
      ) : (
        <div className="mt-6 flex flex-col divide-y divide-border border-y border-border">
          {papers.map((p) => (
            <Link
              key={p.slug}
              href={`/research/papers/${p.slug}`}
              className="block py-4 hover:bg-surface/50"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="font-data text-xs text-text-muted">{p.estado}</span>
                <span className="text-xs text-text-muted">{fmtFecha(p.fecha)}</span>
              </div>
              <p className="mt-1 font-display font-medium text-text">{p.titulo}</p>
              {p.autores && <p className="mt-0.5 text-xs text-text-muted">{p.autores}</p>}
              <p className="mt-1 text-sm leading-relaxed text-text-muted">{p.resumen}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
