import Link from "next/link";
import { listHypotheses, contarHipotesisPorEstado } from "@/lib/aqr/db";

type Hipotesis = {
  id: number;
  codigo: string;
  nombre: string;
  universo: string | null;
  horizonte: string | null;
  estado: string;
};

const COLOR_ESTADO: Record<string, string> = {
  PROPOSED: "text-text-muted",
  DESIGNED: "text-blue-400",
  EXPERIMENTAL: "text-blue-400",
  VALIDATED: "text-data-up",
  REJECTED: "text-data-down",
  INCONCLUSIVE: "text-gold",
  MIXED: "text-gold",
};

export default async function HipotesisPage() {
  let hipotesis: Hipotesis[] = [];
  let conteo: Record<string, number> = {};
  let error: string | null = null;
  try {
    [hipotesis, conteo] = await Promise.all([
      listHypotheses(100) as Promise<Hipotesis[]>,
      contarHipotesisPorEstado() as Promise<Record<string, number>>,
    ]);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research" className="hover:underline">Research</Link> · Hypothesis Lab
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Hypothesis Lab</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Cada hipótesis que AQR formula queda aquí con su fundamento, universo, horizonte y métrica de
        éxito fijados antes de correr el experimento: un hallazgo no cuenta sin validación fuera de
        muestra, y un rechazo se documenta igual que un acierto.
      </p>

      {error ? (
        <p className="mt-6 text-sm text-data-down">No se pudo conectar con AQR: {error}</p>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap gap-6">
            {Object.entries(conteo).map(([k, n]) => (
              <div key={k} className="flex flex-col items-start">
                <span className={`font-display text-xl font-semibold ${COLOR_ESTADO[k] ?? "text-text"}`}>{n}</span>
                <span className="text-[11px] uppercase tracking-wide text-text-muted">{k}</span>
              </div>
            ))}
          </div>

          {hipotesis.length === 0 ? (
            <p className="mt-6 text-sm text-text-muted">
              Todavía no hay hipótesis registradas — se formulan al correr un ciclo del motor (una
              fuente no siempre deriva en una hipótesis testeable: AQR lo dice cuando descarta una, no
              fuerza una débil).
            </p>
          ) : (
            <div className="mt-6 overflow-x-auto">
              <table className="tabla-apilada w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-text-muted">
                  <tr>
                    <th className="py-2 pr-4">Código</th>
                    <th className="py-2 pr-4">Nombre</th>
                    <th className="py-2 pr-4">Universo</th>
                    <th className="py-2 pr-4">Horizonte</th>
                    <th className="py-2">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {hipotesis.map((h) => (
                    <tr key={h.id}>
                      <td data-label="Código" className="py-2 pr-4 font-data text-xs text-text-muted">{h.codigo}</td>
                      <td data-label="Nombre" className="py-2 pr-4 text-text">{h.nombre}</td>
                      <td data-label="Universo" className="py-2 pr-4 text-text-muted">{h.universo || "—"}</td>
                      <td data-label="Horizonte" className="py-2 pr-4 text-text-muted">{h.horizonte || "—"}</td>
                      <td data-label="Estado" className={`py-2 text-xs font-semibold ${COLOR_ESTADO[h.estado] ?? "text-text-muted"}`}>
                        {h.estado}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
