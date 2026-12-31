import Link from "next/link";
import { getAqrPapers } from "@/lib/aqr/papers";

function fmtFecha(f: string): string {
  return new Date(f).toLocaleDateString("es-MX", { year: "numeric", month: "long", day: "numeric" });
}

export default function AqrPapersPage() {
  const papers = getAqrPapers();

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research" className="hover:underline">Research</Link> · Papers
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Papers de AQR</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Papers científicos que el propio proceso de AQR genera a partir de su
        historial acumulado de hipótesis, experimentos y veredictos reales —
        no resúmenes de un paper externo (eso vive en cada ficha de{" "}
        <a
          href="https://github.com/jesusmariogonz/aqr-open-research"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          aqr-open-research
        </a>
        ), sino análisis propios de métodos, construidos por la síntesis
        interpretativa semanal que lee el historial completo del pipeline en
        busca de patrones. Cada uno se publica con su descripción completa,
        los resultados reales que encontró (si los hay) y el PDF para
        descargar.
      </p>

      {papers.length === 0 ? (
        <p className="mt-6 text-sm text-text-muted">Todavía no se ha publicado ningún paper.</p>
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
