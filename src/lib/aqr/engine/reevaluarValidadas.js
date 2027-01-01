/* ============================================================
   Re-evaluación de hipótesis VALIDATED con la regla vigente.
   ------------------------------------------------------------
   Antes de POLICY_VERSION 1.1.0 el criterio de DSR usaba `dsr`, que se
   saturaba en 1. Aquí se vuelve a evaluar contra DISCOVERY el último
   backtest real de cada hipótesis validada. En corridas sin `dsr_v2` se
   usa la aproximación de memoria.js (dsrCorregido) y se dice así.

   Solo calcula el plan: no escribe nada. Aplicarlo agrega una evaluación
   nueva y cambia `hypotheses.estado`; la clasificación original del
   backtest y sus evaluaciones anteriores no se tocan.
   ============================================================ */

import { evaluarConPolicy, estadoPolicyAEstadoHipotesis } from "./policyEngine.js";
import { dsrCorregido } from "./memoria.js";
import { normalizarFrecuencia } from "./heuristicasFeatures.js";
import { asJson } from "../json.js";

/** @param {{hipotesis_id: number, codigo: string, nombre: string, resultado_id: number, metricas: any, config: any}[]} filas */
export function planReevaluacion(filas) {
  return filas.map((fila) => {
    const m = asJson(fila.metricas);
    const config = asJson(fila.config) || {};
    const base = {
      hipotesisId: fila.hipotesis_id,
      resultadoId: fila.resultado_id,
      codigo: fila.codigo,
      nombre: fila.nombre,
    };
    const sinCambio = (motivo) => ({ ...base, cambia: false, nuevo: "VALIDATED", dsr: null, aproximado: false, placebo: null, motivo, evaluacion: null });

    if (!m || typeof m.dsr !== "number" || typeof m.placebo_p_valor !== "number") {
      return sinCambio("sin_metricas");
    }

    let metricas = m;
    let aproximado = false;
    if (typeof m.dsr_v2 !== "number") {
      const frecuencia = (m.periodos_por_anio ?? 0) > 400 ? "horaria" : normalizarFrecuencia(config.frecuencia);
      const corregido = dsrCorregido(m, frecuencia);
      if (!corregido) return sinCambio("sin_correccion");
      metricas = { ...m, dsr_v2: corregido.valor };
      aproximado = true;
    }

    const evaluacion = evaluarConPolicy({
      metricas,
      direccionEsperada: config.direccion_esperada === "negativa" ? "negativa" : "positiva",
      perfil: "DISCOVERY",
    });
    if (aproximado) {
      evaluacion.explicacion = `DSR corregido APROXIMADO (corrida sin dsr_v2: asimetría 0, curtosis 3, sin autocorrelación). ${evaluacion.explicacion}`;
    }
    const nuevo = estadoPolicyAEstadoHipotesis(evaluacion.estado);
    return {
      ...base,
      cambia: nuevo !== "VALIDATED",
      nuevo,
      dsr: metricas.dsr_v2,
      aproximado,
      placebo: m.placebo_p_valor,
      motivo: null,
      evaluacion,
    };
  });
}
