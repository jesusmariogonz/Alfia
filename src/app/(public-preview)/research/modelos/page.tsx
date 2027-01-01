import Link from "next/link";
import { listModelVersions, listTrainingRuns, listFilasMemoria } from "@/lib/aqr/db";
import { progresoHaciaEntrenamiento } from "@/lib/aqr/engine/learning";
import { construirMemoria } from "@/lib/aqr/engine/memoria";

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
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research" className="hover:underline">Research</Link> · Model Intelligence
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Model Intelligence</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        El módulo más importante del proyecto: los modelos cuantitativos propios que AQR entrena con
        el conocimiento acumulado — arquitectura, dataset de entrenamiento, métricas fuera de muestra,
        versión vigente y qué cambió respecto a la anterior.
      </p>

      {error ? (
        <p className="mt-6 text-sm text-data-down">No se pudo conectar con AQR: {error}</p>
      ) : (
        <>
          <div className="mt-6 rounded-lg border border-border bg-surface p-4 text-sm text-text-muted">
            <strong className="text-text">Entrenamiento en sombra.</strong> Solo se ajusta un modelo con
            al menos 60 hipótesis informativas (20 positivas y 20 negativas), se valida hacia adelante en
            el tiempo contra una línea base y nunca interviene en un veredicto. Corridas reales
            acumuladas: <strong className="text-text">{progreso?.nReales ?? 0}</strong>.
          </div>

          {memoria && (
            <div className="mt-8">
              <h2 className="font-display text-sm font-semibold text-text">Memoria estadística</h2>
              <p className="mt-2 max-w-2xl text-sm text-text-muted">
                Una fila por hipótesis. Es una medición en paralelo: usa el DSR con unidades
                consistentes y no cambia ningún veredicto. Éxito en paralelo: {memoria.global.exitos} de{" "}
                {memoria.global.n} hipótesis ({pct(memoria.global.tasa)}, intervalo 95%{" "}
                {pct(memoria.global.bajo)}–{pct(memoria.global.alto)}).
              </p>

              <div className="mt-4 overflow-x-auto">
                <table className="tabla-apilada w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Familia</th>
                      <th className="py-2 pr-4">Éxitos / n</th>
                      <th className="py-2 pr-4">Intervalo 95%</th>
                      <th className="py-2">Tasa ajustada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {memoria.familias.map((f) => (
                      <tr key={String(f.familia)}>
                        <td data-label="Familia" className="py-2 pr-4 text-text">{String(f.familia)}</td>
                        <td data-label="Éxitos / n" className="py-2 pr-4 text-text-muted">{f.exitos} / {f.n}</td>
                        <td data-label="Intervalo 95%" className="py-2 pr-4 text-text-muted">{pct(f.bajo)}–{pct(f.alto)}</td>
                        <td data-label="Tasa ajustada" className="py-2 text-text-muted">{pct(f.tasaAjustada)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="mt-4 text-xs text-text-muted">
                Corridas sin resultado, por tipo de falla:{" "}
                {Object.entries(memoria.fallas).map(([tipo, n]) => `${tipo.replaceAll("_", " ")} ${n}`).join(" · ") || "ninguna"}.
              </p>
            </div>
          )}

          <div className="mt-8">
            <h2 className="font-display text-sm font-semibold text-text">Model Learning History</h2>
            {versiones.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">
                Sin versiones todavía — ninguna se crea sin superar el mínimo de evidencia real de arriba.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="tabla-apilada w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Nombre</th>
                      <th className="py-2 pr-4">Arquitectura</th>
                      <th className="py-2 pr-4">Estado</th>
                      <th className="py-2 pr-4">Métricas OOS</th>
                      <th className="py-2">Creado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {versiones.map((v) => (
                      <tr key={v.id}>
                        <td data-label="Nombre" className="py-2 pr-4 text-text">{v.nombre}</td>
                        <td data-label="Arquitectura" className="py-2 pr-4 text-text-muted">{v.arquitectura}</td>
                        <td data-label="Estado" className="py-2 pr-4 text-text-muted">{v.estado}</td>
                        <td data-label="Métricas OOS" className="py-2 pr-4 font-data text-xs text-text-muted">{JSON.stringify(v.metricas_oos)}</td>
                        <td data-label="Creado" className="py-2 text-text-muted">{new Date(v.created_at).toLocaleString("es-MX")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="mt-8">
            <h2 className="font-display text-sm font-semibold text-text">Corridas de entrenamiento</h2>
            {corridas.length === 0 ? (
              <p className="mt-2 text-sm text-text-muted">Sin corridas todavía.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="tabla-apilada w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-text-muted">
                    <tr>
                      <th className="py-2 pr-4">Estado</th>
                      <th className="py-2 pr-4">Proveedor</th>
                      <th className="py-2 pr-4">Costo</th>
                      <th className="py-2">Cuándo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {corridas.map((c) => (
                      <tr key={c.id}>
                        <td data-label="Estado" className="py-2 pr-4 text-text">{c.estado}</td>
                        <td data-label="Proveedor" className="py-2 pr-4 text-text-muted">
                          {c.proveedor === "mock" ? <span className="text-gold">SIMULADO</span> : c.proveedor}
                        </td>
                        <td data-label="Costo" className="py-2 pr-4 text-text-muted">${Number(c.costo_usd || 0).toFixed(2)}</td>
                        <td data-label="Cuándo" className="py-2 text-text-muted">{new Date(c.created_at).toLocaleString("es-MX")}</td>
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
