import Link from "next/link";
import { listResearchDecisions, listLearningRecords } from "@/lib/aqr/db";

type Decision = { id: number; siguiente_paso: string; razon: string; created_at: string };
type Aprendizaje = {
  id: number;
  tipo: string;
  contenido: string;
  hipotesis_codigo: string | null;
  created_at: string;
};

export default async function ConocimientoPage() {
  let decisiones: Decision[] = [];
  let aprendizajes: Aprendizaje[] = [];
  let error: string | null = null;
  try {
    [decisiones, aprendizajes] = await Promise.all([
      listResearchDecisions(20) as Promise<Decision[]>,
      listLearningRecords(20) as Promise<Aprendizaje[]>,
    ]);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research" className="hover:underline">Research</Link> · Knowledge Base
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Knowledge Base</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Memoria estructurada de todo lo que AQR ha aprendido, incluidos los experimentos fallidos — un
        rechazo documentado aquí evita que AQR vuelva a proponer la misma hipótesis sin saberlo.
      </p>

      {error ? (
        <p className="mt-6 text-sm text-data-down">No se pudo conectar con AQR: {error}</p>
      ) : (
        <>
          <div className="mt-8">
            <h2 className="font-display text-sm font-semibold text-text">Últimas decisiones de qué investigar después</h2>
            {decisiones.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">Todavía no hay decisiones registradas.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Siguiente paso</th>
                      <th className="py-2 pr-4">Razón</th>
                      <th className="py-2">Cuándo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {decisiones.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 pr-4 text-text">{d.siguiente_paso}</td>
                        <td className="py-2 pr-4 text-text-muted">{d.razon}</td>
                        <td className="py-2 text-text-muted">{new Date(d.created_at).toLocaleString("es-MX")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-8">
            <h2 className="font-display text-sm font-semibold text-text">Aprendizajes registrados</h2>
            {aprendizajes.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">Todavía no hay aprendizajes registrados.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Tipo</th>
                      <th className="py-2 pr-4">Contenido</th>
                      <th className="py-2 pr-4">Hipótesis</th>
                      <th className="py-2">Cuándo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {aprendizajes.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 pr-4 text-text-muted">{a.tipo}</td>
                        <td className="py-2 pr-4 text-text">{a.contenido}</td>
                        <td className="py-2 pr-4 font-data text-xs text-text-muted">{a.hipotesis_codigo || "—"}</td>
                        <td className="py-2 text-text-muted">{new Date(a.created_at).toLocaleString("es-MX")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
