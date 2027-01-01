import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getAqrPapers, getAqrPaper } from "@/lib/aqr/papers";

export function generateStaticParams() {
  return getAqrPapers().map((p) => ({ slug: p.slug }));
}

function fmtFecha(f: string): string {
  return new Date(f).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

export default async function AqrPaperDetallePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const paper = getAqrPaper(slug);
  if (!paper) notFound();

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research/technical" className="hover:underline">Technical</Link> ·{" "}
        <Link href="/research/papers" className="hover:underline">Papers</Link>
      </p>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-4">
          <span className="font-data text-xs text-text-muted">{paper.estado}</span>
          <span className="text-xs text-text-muted">{fmtFecha(paper.fecha)}</span>
        </div>
        <h1 className="mt-1 font-display text-2xl font-semibold text-text">{paper.titulo}</h1>
        {paper.tituloOriginal && paper.tituloOriginal !== paper.titulo && (
          <p className="mt-1 text-sm italic text-text-muted">{paper.tituloOriginal}</p>
        )}
        {paper.autores && <p className="mt-1 text-xs text-text-muted">{paper.autores}</p>}

        <p className="mt-4 flex flex-wrap gap-3 text-sm">
          {paper.pdf && (
            <a href={paper.pdf} download className="rounded-md bg-green-bright px-3 py-1.5 font-medium text-bg">
              Download PDF
            </a>
          )}
          {paper.pdf && (
            <a
              href={paper.pdf}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-border px-3 py-1.5 text-text"
            >
              View PDF
            </a>
          )}
          {paper.fuenteRepo && (
            <a
              href={paper.fuenteRepo}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-border px-3 py-1.5 text-text"
            >
              View source (.tex) on GitHub
            </a>
          )}
        </p>
      </div>

      {paper.hallazgos.length > 0 && (
        <div className="mt-6">
          <h2 className="font-display text-lg font-semibold text-text">Main results</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-text-muted">
            {paper.hallazgos.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="prose prose-invert mt-8 max-w-none text-sm text-text-muted">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{paper.content}</ReactMarkdown>
      </div>

      {paper.pdf && (
        <p className="mt-8">
          <a href={paper.pdf} download className="rounded-md bg-green-bright px-3 py-1.5 font-medium text-bg">
            Download PDF
          </a>
        </p>
      )}
    </div>
  );
}
