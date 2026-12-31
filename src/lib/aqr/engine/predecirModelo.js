/* ============================================================
   predecirModelo.js -- aplica el modelo en SOMBRA como DIAGNÓSTICO,
   nunca como gate: la probabilidad se guarda en aqr.model_predictions
   para medir después si el modelo acierta. El Policy Engine sigue siendo
   el único que decide el veredicto. El modelo es la regresión logística
   de compute/modal/validacion.py, guardada como JSON.
   ============================================================ */

import { construirFeatures } from "./learning";
import { obtenerModelVersionUsablePredecir, registrarPrediccionModelo } from "@/lib/aqr/db";
import { evaluarLogistica } from "./memoria";

/** Corre el modelo en sombra (o ACTIVO) más reciente que SÍ tiene modelo
 *  guardado contra un experimento ya resuelto. Nunca lanza: si no hay
 *  modelo usable, o el dump no se puede interpretar, devuelve
 *  {ok:false, razon} -- un diagnóstico que falla no debe tumbar el
 *  ciclo real. */
export async function predecirProbabilidadExito({ config, metricas, textoHipotesis }) {
  const modelVersion = await obtenerModelVersionUsablePredecir();
  if (!modelVersion) {
    return { ok: false, razon: "Sin ningún modelo en sombra guardado todavía." };
  }

  try {
    const features = construirFeatures({ config, metricas, textoHipotesis });
    const probabilidad = evaluarLogistica(modelVersion.modelo_texto, features);
    return { ok: true, probabilidad, modelVersionId: modelVersion.id, features };
  } catch (err) {
    return { ok: false, razon: `Error interpretando el modelo guardado: ${err.message || String(err)}` };
  }
}

/** Diagnóstico de un experimento ya resuelto: predice y registra el
 *  resultado en aqr.model_predictions, junto al experimento real --
 *  nunca cambia el veredicto de VALIDATE, solo deja un dato para medir
 *  calibración más adelante (¿el modelo tiende a acertar?). Se llama
 *  SIEMPRE que haya metricas reales, pase lo que pase con el modelo:
 *  un error aquí se reporta pero nunca interrumpe el ciclo. */
export async function registrarDiagnosticoModelo({ experimentId, config, metricas, textoHipotesis }) {
  const prediccion = await predecirProbabilidadExito({ config, metricas, textoHipotesis });
  if (!prediccion.ok) return prediccion;
  await registrarPrediccionModelo({
    experimentId,
    modelVersionId: prediccion.modelVersionId,
    probabilidad: prediccion.probabilidad,
    features: prediccion.features,
  });
  return prediccion;
}
