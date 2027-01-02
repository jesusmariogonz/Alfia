import Link from "next/link";
import { enDeep } from "@/lib/i18n/aqr-en";
import { listResearchSources } from "@/lib/aqr/db";

type Fuente = {
  id: number;
  titulo: string;
  url: string | null;
  tipo: string;
  licencia: string | null;
  resumen: string | null;
  created_at: string;
};

const ETIQUETA_TIPO: Record<string, string> = {
  paper: "Academic paper",
  repo: "Repository",
  dataset: "Dataset",
  otro: "Other source",
};

export default async function ExploradorPage() {
  let fuentes: Fuente[] = [];
  let error: string | null = null;
  try {
    fuentes = enDeep((await listResearchSources(100)) as Fuente[]);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research/technical" className="hover:underline">Technical</Link> · Source Explorer
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Source Explorer</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Sources AQR consults during the discovery stage of each cycle: academic papers (arXiv, SSRN), code
        repositories and anomalies already documented in the literature, respecting each source&apos;s licence
        and terms of use.
      </p>

      {error ? (
        <p className="mt-6 text-sm text-data-down">Could not load the research database.</p>
      ) : fuentes.length === 0 ? (
        <p className="mt-6 text-sm text-text-muted">
          No sources yet. They are recorded when the engine runs a cycle.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="tabla-apilada w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-text-muted">
              <tr>
                <th className="py-2 pr-4">Title</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">License</th>
                <th className="py-2 pr-4">Summary</th>
                <th className="py-2">Consulted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {fuentes.map((f) => (
                <tr key={f.id}>
                  <td data-label="Title" className="py-2 pr-4 text-text">
                    {f.url ? (
                      <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-green-bright hover:underline">
                        {f.titulo}
                      </a>
                    ) : (
                      f.titulo
                    )}
                  </td>
                  <td data-label="Type" className="py-2 pr-4 text-text-muted">{ETIQUETA_TIPO[f.tipo] ?? f.tipo}</td>
                  <td data-label="License" className="py-2 pr-4 text-text-muted">{f.licencia || "—"}</td>
                  <td data-label="Summary" className="py-2 pr-4 text-text-muted"><p className="line-clamp-4 md:min-w-64">{f.resumen?.replaceAll("&amp;", "&") || "—"}</p></td>
                  <td data-label="Consulted" className="py-2 text-text-muted">{new Date(f.created_at).toLocaleDateString("en-US")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
