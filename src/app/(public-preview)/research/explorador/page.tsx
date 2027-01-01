import Link from "next/link";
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
  paper: "Paper académico",
  repo: "Repositorio",
  dataset: "Dataset",
  otro: "Otra fuente",
};

export default async function ExploradorPage() {
  let fuentes: Fuente[] = [];
  let error: string | null = null;
  try {
    fuentes = (await listResearchSources(100)) as Fuente[];
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research" className="hover:underline">Research</Link> · Research Explorer
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Research Explorer</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Fuentes que AQR consulta en la etapa de descubrimiento de cada ciclo: papers académicos (arXiv,
        SSRN), repositorios de código y anomalías ya documentadas en la literatura — siempre respetando
        licencia y términos de uso de cada fuente.
      </p>

      {error ? (
        <p className="mt-6 text-sm text-data-down">No se pudo conectar con AQR: {error}</p>
      ) : fuentes.length === 0 ? (
        <p className="mt-6 text-sm text-text-muted">
          Todavía no hay fuentes registradas — se registran al correr un ciclo del motor.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="tabla-apilada w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-text-muted">
              <tr>
                <th className="py-2 pr-4">Título</th>
                <th className="py-2 pr-4">Tipo</th>
                <th className="py-2 pr-4">Licencia</th>
                <th className="py-2 pr-4">Resumen</th>
                <th className="py-2">Consultada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {fuentes.map((f) => (
                <tr key={f.id}>
                  <td data-label="Título" className="py-2 pr-4 text-text">
                    {f.url ? (
                      <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-green-bright hover:underline">
                        {f.titulo}
                      </a>
                    ) : (
                      f.titulo
                    )}
                  </td>
                  <td data-label="Tipo" className="py-2 pr-4 text-text-muted">{ETIQUETA_TIPO[f.tipo] ?? f.tipo}</td>
                  <td data-label="Licencia" className="py-2 pr-4 text-text-muted">{f.licencia || "—"}</td>
                  <td data-label="Resumen" className="py-2 pr-4 text-text-muted"><p className="line-clamp-4 md:min-w-64">{f.resumen?.replaceAll("&amp;", "&") || "—"}</p></td>
                  <td data-label="Consultada" className="py-2 text-text-muted">{new Date(f.created_at).toLocaleDateString("es-MX")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
