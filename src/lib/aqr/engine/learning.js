/* ============================================================
   Learning Engine -- dataset y solicitud de entrenamiento, vía la misma
   Compute Provider Interface que usa EXPERIMENT. El protocolo de
   validación y promoción vive en compute/modal/validacion.py. Nada de
   aquí participa en VALIDATE ni en DECIDE.
   ============================================================ */

import {
  contarExperimentosReales,
  crearDataset,
  crearTrainingRun,
  cerrarTrainingRun,
  crearModelVersion,
  obtenerModelVersionMasReciente,
  obtenerUltimoDataset,
  listFilasMemoria,
} from "@/lib/aqr/db";
import { getComputeProvider } from "@/lib/aqr/compute";
import { construirFeatures } from "@/lib/aqr/engine/heuristicasFeatures";
import { construirMemoria } from "@/lib/aqr/engine/memoria";

export const MINIMO_EXPERIMENTOS_REALES = 20;
// Mismos mínimos que compute/modal/validacion.py, para no mandar un job
// que de todas formas se negaría a ajustar.
export const MINIMO_FILAS_INFORMATIVAS = 60;
export const MINIMO_POR_CLASE = 20;
// Ventana intocable, igual que en validacion.py ("hasta" es exclusivo).
const HOLDOUT_DESDE = new Date("2027-04-01");
const HOLDOUT_HASTA = new Date("2027-07-01");

export { construirFeatures };

/** Dataset de entrenamiento: UNA fila por hipótesis (nunca una por
 *  corrida, para que las repeticiones no inflen la muestra ni queden a
 *  los dos lados de la validación), con variables conocidas antes del
 *  backtest y la etiqueta en paralelo (DSR corregido, ver memoria.js). */
export async function construirDatasetEntrenamiento() {
  const memoria = construirMemoria(await listFilasMemoria());
  const filas = memoria.hipotesis
    .filter((h) => h.etiquetaParalela !== null)
    .filter((h) => {
      const fecha = new Date(h.primeraFecha);
      return fecha < HOLDOUT_DESDE || fecha >= HOLDOUT_HASTA;
    })
    .map((h) => ({
      grupo: h.hipotesisId,
      fecha: h.primeraFecha,
      label: h.etiquetaParalela,
      features: h.variablesPrevias,
    }))
    .sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
  const nPositivos = filas.filter((f) => f.label === 1).length;
  const nNegativos = filas.length - nPositivos;

  return {
    n: memoria.totalCorridas,
    filas,
    nInformativas: filas.length,
    nPositivos,
    nNegativos,
    mensaje: `${memoria.totalCorridas} corridas reales, ${filas.length} hipótesis informativas: ${nPositivos} positivas / ${nNegativos} negativas (etiqueta en paralelo, DSR corregido).`,
  };
}

/** Solicita un entrenamiento vía la Compute Provider Interface — SOLO si
 *  hay evidencia real, informativa y balanceada suficiente. Persiste el
 *  dataset y la corrida siempre (éxito o no); solo crea un
 *  model_version (SOMBRA, nunca ACTIVO) si el ajuste de hecho supera
 *  la línea base trivial fuera de muestra. */
export async function solicitarEntrenamiento() {
  const dataset = await construirDatasetEntrenamiento();

  if (dataset.n < MINIMO_EXPERIMENTOS_REALES) {
    return {
      ok: false,
      pendiente: true,
      razon: `Se requieren al menos ${MINIMO_EXPERIMENTOS_REALES} experimentos reales para entrenar (hay ${dataset.n}). ${dataset.mensaje}`,
    };
  }

  if (
    dataset.nInformativas < MINIMO_FILAS_INFORMATIVAS ||
    dataset.nPositivos < MINIMO_POR_CLASE ||
    dataset.nNegativos < MINIMO_POR_CLASE
  ) {
    return {
      ok: false,
      pendiente: true,
      razon: `Se pasó el mínimo bruto de ${MINIMO_EXPERIMENTOS_REALES}, pero la evidencia útil sigue siendo insuficiente: ` +
        `${dataset.nInformativas} filas informativas (mínimo ${MINIMO_FILAS_INFORMATIVAS}), ${dataset.nPositivos} positivas y ` +
        `${dataset.nNegativos} negativas (mínimo ${MINIMO_POR_CLASE} de cada clase). Mejor no entrenar que ajustar algo con una clase ` +
        `casi vacía y llamarlo "modelo".`,
    };
  }

  // Entrenar es gratis (LightGBM sobre unas pocas decenas de filas),
  // pero correrlo sobre EXACTAMENTE los mismos datos que la última vez
  // no agrega nada -- solo ensucia aqr.datasets/training_runs con
  // corridas idénticas. El cron semanal (ver .github/workflows/
  // aqr-entrenar.yml) depende de este chequeo para poder llamarse de
  // más sin costo: si DISCOVER no produjo evidencia informativa nueva
  // desde la última corrida, se reporta y no se escribe nada.
  const ultimoDataset = await obtenerUltimoDataset();
  if (ultimoDataset && ultimoDataset.n_filas === dataset.nInformativas) {
    return {
      ok: false,
      pendiente: true,
      razon: `Sin evidencia informativa nueva desde la última corrida (${dataset.nInformativas} filas, igual que el dataset #${ultimoDataset.id} del ${new Date(ultimoDataset.created_at).toISOString().slice(0, 10)}) -- no se reentrena sobre los mismos datos.`,
    };
  }

  const provider = getComputeProvider();
  const datasetRow = await crearDataset({
    nombre: `dataset-${new Date().toISOString().slice(0, 10)}-${dataset.nInformativas}filas`,
    descripcion: `${dataset.nInformativas} experimentos reales informativos (${dataset.nPositivos} positivos / ${dataset.nNegativos} negativos). Una fila por hipótesis; etiqueta en paralelo (DSR corregido + placebo + dirección), distinta del veredicto de VALIDATE.`,
    nFilas: dataset.nInformativas,
    ventanaInicio: dataset.filas[0]?.createdAt ? new Date(dataset.filas[0].createdAt).toISOString().slice(0, 10) : null,
    ventanaFin: dataset.filas.at(-1)?.createdAt ? new Date(dataset.filas.at(-1).createdAt).toISOString().slice(0, 10) : null,
  });

  const trainingRun = await crearTrainingRun({ datasetId: datasetRow.id, proveedor: provider.nombre });
  const inicio = Date.now();
  try {
    const envio = await provider.submitJob({
      tipo: "training",
      payload: { filas: dataset.filas },
    });
    let estado = await provider.getJobStatus(envio.jobId);
    const limiteSondeoMs = 120_000;
    while (estado.estado === "CORRIENDO" && Date.now() - inicio < limiteSondeoMs) {
      await new Promise((r) => setTimeout(r, 3000));
      estado = await provider.getJobStatus(envio.jobId);
    }
    const duracionMs = Date.now() - inicio;
    const costoJob = estado.costoUsd || 0;

    if (estado.estado !== "COMPLETADO") {
      const error = estado.error || "El job de entrenamiento siguió corriendo más allá del tiempo de sondeo de este request.";
      await cerrarTrainingRun(trainingRun.id, { estado: "ERROR", duracionMs, costoUsd: costoJob, error });
      return { ok: false, error, trainingRunId: trainingRun.id, datasetId: datasetRow.id };
    }

    const resultado = estado.resultado || {};
    if (resultado.error) {
      await cerrarTrainingRun(trainingRun.id, { estado: "ERROR", duracionMs, costoUsd: costoJob, error: resultado.error });
      return { ok: true, promovido: false, resultado, trainingRunId: trainingRun.id, datasetId: datasetRow.id };
    }

    let modelVersion = null;
    if (resultado.supera_baseline) {
      const padre = await obtenerModelVersionMasReciente();
      modelVersion = await crearModelVersion({
        parentVersionId: padre?.id ?? null,
        nombre: `sombra-${new Date().toISOString().slice(0, 10)}`,
        arquitectura: resultado.arquitectura || "logistica-l2",
        datasetId: datasetRow.id,
        hiperparametros: resultado.hiperparametros || {},
        metricasOos: resultado.metricas_val || {},
        estado: "SOMBRA",
        proveedor: provider.nombre,
        modeloTexto: resultado.modelo_texto || null,
        columnasModelo: resultado.columnas_modelo || null,
      });
    }

    await cerrarTrainingRun(trainingRun.id, {
      estado: "COMPLETADO",
      modelVersionId: modelVersion?.id ?? null,
      duracionMs,
      costoUsd: costoJob,
      error: null,
    });

    return {
      ok: true,
      promovido: !!modelVersion,
      modelVersionId: modelVersion?.id ?? null,
      resultado,
      trainingRunId: trainingRun.id,
      datasetId: datasetRow.id,
    };
  } catch (err) {
    await cerrarTrainingRun(trainingRun.id, { estado: "ERROR", error: err.message || String(err) });
    throw err;
  }
}

/** Para la UI de Model Intelligence: cuánto falta para poder entrenar
 *  (solo el gate bruto — el gate fino de balance/informatividad se
 *  evalúa en solicitarEntrenamiento, que es el que de verdad decide). */
export async function progresoHaciaEntrenamiento() {
  const nReales = await contarExperimentosReales();
  return {
    nReales,
    minimo: MINIMO_EXPERIMENTOS_REALES,
    listo: nReales >= MINIMO_EXPERIMENTOS_REALES,
  };
}

/** Paso LEARN, al final de cada ciclo. El resultado de la hipótesis
 *  (aprobada o no) ya quedó guardado en las etapas anteriores; aquí se
 *  resume la memoria y, si la evidencia alcanza, se entrena en sombra.
 *  Nunca lanza y nunca toca un veredicto.
 *  @param {{puedeEntrenar: boolean}} args false si al ciclo ya no le
 *  queda tiempo para un job de entrenamiento. */
export async function aprenderDelCiclo({ puedeEntrenar }) {
  try {
    const memoria = construirMemoria(await listFilasMemoria());
    const { exitos, n } = memoria.global;
    const resumen = `${n} hipótesis en memoria, ${exitos} con éxito en paralelo.`;
    if (!puedeEntrenar) {
      return { ok: true, razon: `${resumen} Sin tiempo para evaluar el entrenamiento en este ciclo.` };
    }
    const entrenamiento = await solicitarEntrenamiento();
    return {
      ok: true,
      razon: `${resumen} ${entrenamiento.razon || entrenamiento.error || (entrenamiento.promovido ? "Modelo nuevo en sombra." : entrenamiento.resultado?.error || entrenamiento.resultado?.nota || "")}`,
      entrenado: Boolean(entrenamiento.ok),
      promovido: Boolean(entrenamiento.promovido),
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}
