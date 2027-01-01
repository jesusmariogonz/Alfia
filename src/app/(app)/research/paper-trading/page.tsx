import Link from "next/link";
import { listPaperDeployments, listSnapshotsPesos, listPaperPositions } from "@/lib/aqr/db";

type Deployment = {
  id: number;
  hipotesis_codigo: string;
  hipotesis_nombre: string;
  estado: string;
  capital_asignado_usd: number | string;
  activada_at: string;
};

type Snapshot = { id: number; fecha_pesos: string; pesos: unknown };

type Posicion = {
  id: number;
  created_at: string;
  symbol: string;
  direccion: string;
  monto_usd: number | string | null;
  estado: string;
  nota: string | null;
};

const COLOR_ESTADO_POSICION: Record<string, string> = {
  PROPUESTA: "text-gold",
  EJECUTADA: "text-data-up",
  CERRADA: "text-text-muted",
  RECHAZADA: "text-data-down",
  EXPIRADA: "text-data-down",
};

export default async function PaperTradingPage() {
  let deployments: Deployment[] = [];
  const detalles: Record<number, { snapshots: Snapshot[]; posiciones: Posicion[] }> = {};
  let error: string | null = null;

  try {
    deployments = (await listPaperDeployments()) as Deployment[];
    await Promise.all(
      deployments.map(async (d) => {
        const [snapshots, posiciones] = await Promise.all([
          listSnapshotsPesos(d.id) as Promise<Snapshot[]>,
          listPaperPositions(d.id) as Promise<Posicion[]>,
        ]);
        detalles[d.id] = { snapshots, posiciones };
      }),
    );
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research" className="hover:underline">Research</Link> · Paper Trading
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Paper Trading</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Fase 4 del roadmap. Modo semi-autónomo: AQR calcula la posición objetivo de cada hipótesis
        activa (código determinista, sin tocar ningún bróker) y genera propuestas de operación — pero
        cada operación se ejecuta con aprobación humana explícita, contra una cuenta DEMO. Nunca una
        cuenta real, nunca sin esa aprobación. Solo entra aquí un experimento que ya tenga PASS contra
        el perfil de despliegue más estricto — ver{" "}
        <Link href="/research/experimentos" className="text-green-bright hover:underline">Experiment Lab</Link>.
      </p>

      {error ? (
        <p className="mt-6 text-sm text-data-down">No se pudo conectar con AQR: {error}</p>
      ) : deployments.length === 0 ? (
        <p className="mt-6 text-sm text-text-muted">
          Todavía no hay ningún deployment de paper trading activo — se activa una vez que un
          experimento alcanza validación contra el perfil más estricto.
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-8">
          {deployments.map((d) => {
            const { snapshots, posiciones } = detalles[d.id] ?? { snapshots: [], posiciones: [] };
            const ultimoSnapshot = snapshots[0];
            return (
              <div key={d.id} className="border-t border-border pt-5 first:border-t-0 first:pt-0">
                <h2 className="font-display text-sm font-semibold text-text">
                  Deployment #{d.id} — <code className="font-data text-xs">{d.hipotesis_codigo}</code>: {d.hipotesis_nombre}
                </h2>
                <p className="mt-1 text-xs text-text-muted">
                  Estado: <strong className="text-text">{d.estado}</strong> · Capital asignado: $
                  {Number(d.capital_asignado_usd).toLocaleString("es-MX")} · Activado:{" "}
                  {new Date(d.activada_at).toLocaleString("es-MX")}
                </p>

                {ultimoSnapshot ? (
                  <details open className="mt-3">
                    <summary className="cursor-pointer text-xs text-text-muted hover:text-text">
                      Último peso objetivo calculado ({ultimoSnapshot.fecha_pesos})
                    </summary>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-surface p-3 text-xs text-text-muted">
                      <code>{JSON.stringify(ultimoSnapshot.pesos, null, 2)}</code>
                    </pre>
                  </details>
                ) : (
                  <p className="mt-3 text-sm text-text-muted">
                    Todavía no se ha calculado ningún peso objetivo para este deployment.
                  </p>
                )}

                {posiciones.length === 0 ? (
                  <p className="mt-3 text-sm text-text-muted">Sin posiciones ni propuestas todavía.</p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs uppercase tracking-wide text-text-muted">
                        <tr>
                          <th className="py-2 pr-4">Creada</th>
                          <th className="py-2 pr-4">Símbolo</th>
                          <th className="py-2 pr-4">Dirección</th>
                          <th className="py-2 pr-4">Monto USD</th>
                          <th className="py-2 pr-4">Estado</th>
                          <th className="py-2">Nota</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {posiciones.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 pr-4 text-text-muted">{new Date(p.created_at).toLocaleString("es-MX")}</td>
                            <td className="py-2 pr-4 text-text">{p.symbol}</td>
                            <td className="py-2 pr-4 text-text-muted">{p.direccion}</td>
                            <td className="py-2 pr-4 text-text-muted">
                              {p.monto_usd ? `$${Number(p.monto_usd).toLocaleString("es-MX")}` : "—"}
                            </td>
                            <td className={`py-2 pr-4 ${COLOR_ESTADO_POSICION[p.estado] ?? "text-text-muted"}`}>{p.estado}</td>
                            <td className="py-2 text-xs text-text-muted">{p.nota || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
