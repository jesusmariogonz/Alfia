import Link from "next/link";
import { listExperimentsConResultados } from "@/lib/aqr/db";

type Resultado = {
  id: number;
  created_at: string;
  proveedor: string;
  clasificacion: string | null;
  clasificacion_razon: string | null;
  veredicto: string | null;
  metricas: unknown;
};

type Experimento = {
  id: number;
  hipotesis_codigo: string;
  hipotesis_nombre: string;
  config: unknown;
  estado: string;
  created_at: string;
  codigo_senal: string | null;
  codigo_comparacion: string | null;
  desarrollo_ok: boolean | null;
  desarrollo_error: string | null;
  resultados: Resultado[];
};

const CLASIFICACION_TONE: Record<string, string> = {
  VALIDATED: "text-data-up",
  REJECTED: "text-data-down",
  MIXED: "text-gold",
  INCONCLUSIVE: "text-gold",
};

export default async function ExperimentosPage() {
  let experimentos: Experimento[] = [];
  let error: string | null = null;
  try {
    experimentos = (await listExperimentsConResultados(50)) as Experimento[];
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research" className="hover:underline">Research</Link> · Experiment Lab
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Experiment Lab</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Cada experimento guarda su configuración completa (activos, periodo, costos de transacción,
        slippage) y el hash del dataset usado, para poder reconstruirlo exacto después.
      </p>

      {error ? (
        <p className="mt-6 text-sm text-data-down">No se pudo conectar con AQR: {error}</p>
      ) : experimentos.length === 0 ? (
        <p className="mt-6 text-sm text-text-muted">
          Todavía no hay experimentos — DESIGN crea uno al correr un ciclo del motor.
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-8">
          {experimentos.map((e) => (
            <div key={e.id} className="border-t border-border pt-5 first:border-t-0 first:pt-0">
              <h2 className="font-display text-sm font-semibold text-text">
                Experimento #{e.id} — <code className="font-data text-xs">{e.hipotesis_codigo}</code>: {e.hipotesis_nombre}
              </h2>
              <p className="mt-1 text-xs text-text-muted">
                Estado: {e.estado} · Creado: {new Date(e.created_at).toLocaleString("es-MX")}
              </p>

              {e.codigo_senal && (
                <details className="mt-3 group">
                  <summary className="cursor-pointer text-xs text-text-muted hover:text-text">
                    Código de señal generado por DEVELOP{" "}
                    {e.desarrollo_ok ? "(aceptado por el sandbox)" : "(RECHAZADO por el sandbox)"}
                    {!e.desarrollo_ok && e.desarrollo_error ? ` — ${e.desarrollo_error}` : ""}
                  </summary>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-surface p-3 text-xs text-text-muted">
                    <code>def senal(precios, volumen, parametros):{"\n"}{e.codigo_senal}</code>
                  </pre>
                </details>
              )}

              {e.codigo_comparacion && (
                <details className="mt-3 group">
                  <summary className="cursor-pointer text-xs text-text-muted hover:text-text">
                    Código de comparación (Diebold-Mariano, tratamiento vs. base) generado por DEVELOP
                  </summary>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-surface p-3 text-xs text-text-muted">
                    <code>def comparar_pronostico(precios, volumen, macro, parametros):{"\n"}{e.codigo_comparacion}</code>
                  </pre>
                </details>
              )}

              {e.resultados.length === 0 ? (
                <p className="mt-3 text-sm text-text-muted">Sin resultados todavía.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="tabla-apilada w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-text-muted">
                      <tr>
                        <th className="py-2 pr-4">Corrida</th>
                        <th className="py-2 pr-4">Proveedor</th>
                        <th className="py-2 pr-4">Clasificación</th>
                        <th className="py-2 pr-4">Nota</th>
                        <th className="py-2">Métricas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {e.resultados.map((r) => (
                        <tr key={r.id}>
                          <td data-label="Corrida" className="py-2 pr-4 text-text-muted">{new Date(r.created_at).toLocaleString("es-MX")}</td>
                          <td data-label="Proveedor" className="py-2 pr-4">
                            {r.proveedor === "mock" ? (
                              <span className="text-gold">SIMULADO</span>
                            ) : (
                              <span className="text-data-up">REAL ({r.proveedor})</span>
                            )}
                          </td>
                          <td data-label="Clasificación" className="py-2 pr-4">
                            {r.clasificacion ? (
                              <span className={CLASIFICACION_TONE[r.clasificacion] ?? "text-text-muted"}>
                                {r.clasificacion}
                              </span>
                            ) : (
                              "—"
                            )}
                            {r.clasificacion_razon && (
                              <details className="mt-1 text-xs text-text-muted">
                                <summary className="cursor-pointer hover:text-text">Por qué</summary>
                                <p className="mt-1">{r.clasificacion_razon}</p>
                              </details>
                            )}
                          </td>
                          <td data-label="Nota" className="py-2 pr-4 text-text-muted">{r.veredicto || "—"}</td>
                          <td data-label="Métricas" className="py-2 font-data text-xs text-text-muted">
                            {r.metricas ? (
                              <details>
                                <summary className="cursor-pointer hover:text-text">Ver métricas</summary>
                                <pre className="mt-1 max-h-64 max-w-full overflow-auto whitespace-pre-wrap rounded-lg bg-surface p-2 md:max-w-md">
                                  {JSON.stringify(r.metricas, null, 1)}
                                </pre>
                              </details>
                            ) : (
                              "sin métricas (simulado)"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
