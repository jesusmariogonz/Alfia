import Link from "next/link";
import { enDeep } from "@/lib/i18n/aqr-en";
import { listModelVersions, listTrainingRuns, listFilasMemoria } from "@/lib/aqr/db";
import { progresoHaciaEntrenamiento } from "@/lib/aqr/engine/learning";
import { construirMemoria } from "@/lib/aqr/engine/memoria";
import { FAILURE_LABEL, FAMILY_LABEL } from "@/lib/aqr/ui/model";

type ModelVersion = {
  id: number;
  nombre: string;
  arquitectura: string;
  estado: string;
  metricas_oos: unknown;
  created_at: string;
};

type TrainingRun = {
  id: number;
  estado: string;
  proveedor: string;
  costo_usd: number | string | null;
  created_at: string;
};

const pct = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${Math.round(x * 100)}%`);

export default async function ModelosPage() {
  let progreso: { nReales?: number } | null = null;
  let versiones: ModelVersion[] = [];
  let corridas: TrainingRun[] = [];
  let memoria: ReturnType<typeof construirMemoria> | null = null;
  let error: string | null = null;

  try {
    const filas = await listFilasMemoria();
    [progreso, versiones, corridas] = await Promise.all([
      progresoHaciaEntrenamiento(),
      listModelVersions(20),
      listTrainingRuns(20),
    ]);
    memoria = construirMemoria(filas);
    versiones = enDeep(versiones);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research/technical" className="hover:underline">Technical</Link> · Model Intelligence
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Model Intelligence</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        The quantitative models AQR trains on its accumulated knowledge: architecture, training dataset,
        out-of-sample metrics, current version and what changed from the previous one.
      </p>

      {error ? (
        <p className="mt-6 text-sm text-data-down">Could not load the research database.</p>
      ) : (
        <>
          <div className="mt-6 rounded-lg border border-border bg-surface p-4 text-sm text-text-muted">
            <strong className="text-text">Shadow training.</strong> A model is only fitted with at least 60
            informative hypotheses (20 positive and 20 negative), is validated forward in time against a
            baseline and never takes part in a verdict. Real runs so far: <strong className="text-text">{progreso?.nReales ?? 0}</strong>.
          </div>

          {memoria && (
            <div className="mt-8">
              <h2 className="font-display text-sm font-semibold text-text">Statistical memory</h2>
              <p className="mt-2 max-w-2xl text-sm text-text-muted">
                One row per hypothesis. A parallel measurement: it uses the deflated Sharpe with consistent units
                and changes no verdict. Parallel success: {memoria.global.exitos} of{" "}
                {memoria.global.n} hypotheses ({pct(memoria.global.tasa)}, 95% interval{" "}
                {pct(memoria.global.bajo)}–{pct(memoria.global.alto)}).
              </p>

              <div className="mt-4 overflow-x-auto">
                <table className="tabla-apilada w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Family</th>
                      <th className="py-2 pr-4">Successes / n</th>
                      <th className="py-2 pr-4">95% interval</th>
                      <th className="py-2">Adjusted rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {memoria.familias.map((f) => (
                      <tr key={String(f.familia)}>
                        <td data-label="Family" className="py-2 pr-4 text-text">{FAMILY_LABEL[String(f.familia)] ?? String(f.familia)}</td>
                        <td data-label="Successes / n" className="py-2 pr-4 text-text-muted">{f.exitos} / {f.n}</td>
                        <td data-label="95% interval" className="py-2 pr-4 text-text-muted">{pct(f.bajo)}–{pct(f.alto)}</td>
                        <td data-label="Adjusted rate" className="py-2 text-text-muted">{pct(f.tasaAjustada)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="mt-4 text-xs text-text-muted">
                Runs without a result, by type of failure:{" "}
                {Object.entries(memoria.fallas).map(([tipo, n]) => `${FAILURE_LABEL[tipo] ?? tipo} ${n}`).join(" · ") || "none"}.
              </p>
            </div>
          )}

          <div className="mt-8">
            <h2 className="font-display text-sm font-semibold text-text">Model Learning History</h2>
            {versiones.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">
                No versions yet: none is created without meeting the minimum of real evidence above.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="tabla-apilada w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">Architecture</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4">OOS metrics</th>
                      <th className="py-2">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {versiones.map((v) => (
                      <tr key={v.id}>
                        <td data-label="Name" className="py-2 pr-4 text-text">{v.nombre}</td>
                        <td data-label="Architecture" className="py-2 pr-4 text-text-muted">{v.arquitectura}</td>
                        <td data-label="Status" className="py-2 pr-4 text-text-muted">{v.estado}</td>
                        <td data-label="OOS metrics" className="py-2 pr-4 font-data text-xs text-text-muted">{JSON.stringify(v.metricas_oos)}</td>
                        <td data-label="Created" className="py-2 text-text-muted">{new Date(v.created_at).toLocaleString("en-US")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-8">
            <h2 className="font-display text-sm font-semibold text-text">Training runs</h2>
            {corridas.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">No runs yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="tabla-apilada w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4">Provider</th>
                      <th className="py-2 pr-4">Cost</th>
                      <th className="py-2">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {corridas.map((c) => (
                      <tr key={c.id}>
                        <td data-label="Status" className="py-2 pr-4 text-text">{c.estado}</td>
                        <td data-label="Provider" className="py-2 pr-4 text-text-muted">
                          {c.proveedor === "mock" ? <span className="text-gold">SIMULATED</span> : c.proveedor}
                        </td>
                        <td data-label="Cost" className="py-2 pr-4 text-text-muted">${Number(c.costo_usd || 0).toFixed(2)}</td>
                        <td data-label="When" className="py-2 text-text-muted">{new Date(c.created_at).toLocaleString("en-US")}</td>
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
