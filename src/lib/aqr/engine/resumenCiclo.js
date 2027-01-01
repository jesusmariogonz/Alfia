/* Da forma al resumen del último ciclo para la pantalla del Control Center.
   Solo lee; usa la misma corrección de DSR que el resto de la interfaz. */

import { obtenerResumenSesion } from "../db";
import { dsrCorregido } from "./memoria";
import { normalizarFrecuencia } from "./heuristicasFeatures";
import { asJson } from "../json";

export async function resumenDeCiclo(sessionId) {
  const { computoPendiente, corrida, anotada, evaluacion, errorComputo, decision } = await obtenerResumenSesion(sessionId);
  const config = corrida ? asJson(corrida.config) : null;
  let metricas = corrida ? asJson(corrida.metricas) : null;
  if (metricas && typeof metricas !== "object") metricas = null;
  if (metricas && typeof metricas.dsr_v2 !== "number") {
    const frecuencia = (metricas.periodos_por_anio ?? 0) > 400 ? "horaria" : normalizarFrecuencia(config?.frecuencia);
    const corregido = dsrCorregido(metricas, frecuencia);
    if (corregido) metricas = { ...metricas, dsr_aprox: corregido.valor };
  }
  const h = corrida || anotada;
  return {
    hipotesis: h ? { codigo: h.codigo, nombre: h.nombre, estado: h.estado, universo: h.universo } : null,
    config,
    metricas,
    evaluacion: evaluacion ? { ...evaluacion, parametros: asJson(evaluacion.parametros) } : null,
    errorComputo,
    decision,
    computoPendiente,
  };
}
