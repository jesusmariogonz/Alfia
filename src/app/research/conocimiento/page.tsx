import Link from "next/link";
import { enDeep } from "@/lib/i18n/aqr-en";
import { listResearchDecisions, listLearningRecords } from "@/lib/aqr/db";
import { isPublicNote } from "@/lib/aqr/ui/data";
import { dateTime } from "@/lib/aqr/ui/format";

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
      listLearningRecords(40) as Promise<Aprendizaje[]>,
    ]);
    // Notes quoting privately submitted text are never shown.
    aprendizajes = enDeep(aprendizajes.filter(isPublicNote).slice(0, 20));
    decisiones = enDeep(decisiones);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research/technical" className="hover:underline">Technical</Link> · Knowledge Base
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Knowledge Base</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Structured memory of what AQR has learned, failed experiments included: a documented rejection
        keeps the lab from proposing the same hypothesis again without knowing.
      </p>

      {error ? (
        <p className="mt-6 text-sm text-data-down">Could not load the research database.</p>
      ) : (
        <>
          <div className="mt-8">
            <h2 className="font-display text-sm font-semibold text-text">Latest decisions on what to research next</h2>
            {decisiones.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">No decisions recorded yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="tabla-apilada w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Next step</th>
                      <th className="py-2 pr-4">Reason</th>
                      <th className="py-2">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {decisiones.map((d) => (
                      <tr key={d.id}>
                        <td data-label="Next step" className="py-2 pr-4 text-text">{d.siguiente_paso}</td>
                        <td data-label="Reason" className="py-2 pr-4 text-text-muted">{d.razon}</td>
                        <td data-label="When" className="py-2 text-text-muted">{dateTime(d.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-8">
            <h2 className="font-display text-sm font-semibold text-text">Recorded lessons</h2>
            {aprendizajes.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">No lessons recorded yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="tabla-apilada w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Type</th>
                      <th className="py-2 pr-4">Note</th>
                      <th className="py-2 pr-4">Hypothesis</th>
                      <th className="py-2">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {aprendizajes.map((a) => (
                      <tr key={a.id}>
                        <td data-label="Type" className="py-2 pr-4 text-text-muted">{a.tipo.replaceAll("_", " ")}</td>
                        <td data-label="Note" className="py-2 pr-4 text-text">{a.contenido}</td>
                        <td data-label="Hypothesis" className="py-2 pr-4 font-data text-xs text-text-muted">{a.hipotesis_codigo || "—"}</td>
                        <td data-label="When" className="py-2 text-text-muted">{dateTime(a.created_at)}</td>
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
