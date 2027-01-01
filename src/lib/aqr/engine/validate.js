/* ============================================================
   VALIDATE — clasifica un resultado real de EXPERIMENT contra el perfil
   de madurez correspondiente del POLICY ENGINE (lib/aqr/engine/
   policyEngine.js), ANTES de correr nada.
   ------------------------------------------------------------
   A propósito no usa un LLM: es una comparación de números contra
   umbrales fijos, y un LLM puede leer mal una cifra o "suavizar" un
   resultado negativo. Esto es aritmética determinista — mismo input,
   mismo veredicto, siempre, auditable línea por línea.

   Nunca corre sobre resultados simulados (mock) ni sobre métricas
   nulas sin marcarlas INCONCLUSIVE — jamás VALIDATED/REJECTED sin
   evidencia real.

   Los umbrales ya NO los fija DESIGN por hipótesis (antes leía
   config.dsr_umbral/placebo_p_valor_umbral) -- viven en el Policy Engine,
   un módulo independiente que DESIGN no puede tocar, para que ninguna
   hipótesis pueda aflojar su propio examen. DESIGN sigue fijando
   `direccion_esperada`, porque esa sí es específica de cada hipótesis
   (qué signo predice), no un umbral de rigor.

   Toda hipótesis que llega aquí corre su PRIMER backtest -- no existe
   todavía un mecanismo de "graduación" entre perfiles -- así que se
   evalúa contra DISCOVERY (el perfil permisivo, "ser permisivos al
   descubrir"). Para re-evaluar un resultado ya corrido contra VALIDATION,
   ver reevaluarConPolicy() más abajo, usado por el endpoint de control.
   ============================================================ */

import {
  actualizarEstadoHipotesis, actualizarClasificacionResultado, registrarEvaluacionPolicy,
  actualizarEstadoExperimento, actualizarCodigoSenal, registrarIntentoFallidoDevelop,
} from "@/lib/aqr/db";
import { evaluarConPolicy, estadoPolicyAEstadoHipotesis } from "@/lib/aqr/engine/policyEngine";

/** Cuántas veces se reintenta un resultado con métricas incompletas
 *  (p.ej. serie de retornos vacía o sin varianza) antes de darlo por
 *  INCONCLUSIVE en vez de seguir regenerando código para siempre --
 *  ver el comentario más abajo sobre por qué esto es un fallo técnico,
 *  no un veredicto. */
const MAX_REINTENTOS_METRICAS_INCOMPLETAS = 3;

/** @param {{hipotesis: object, experimento: object, resultado: object}} args */
export async function validarResultado({ hipotesis, experimento, resultado }) {
  const m = resultado?.metricas;
  const config = experimento?.config || {};
  const direccionEsperada = config.direccion_esperada === "negativa" ? "negativa" : "positiva";

  if (!m || typeof m.dsr !== "number" || typeof m.placebo_p_valor !== "number") {
    // Antes esto se marcaba INCONCLUSIVE de una vez, sin importar la causa
    // -- pero `resultado.metricas` puede existir como objeto (por eso
    // ciclo.js lo trata como "COMPLETADO con métricas" y llega hasta
    // aquí) y aun así venir incompleto porque la serie de retornos salió
    // vacía, sin varianza o demasiado corta (visto en vivo: "La serie de
    // retornos resultó vacía..."). Eso es un fallo técnico del backtest,
    // no evidencia real sobre la hipótesis, y merece el mismo tratamiento
    // que los demás fallos técnicos del ciclo: reintentar con código
    // regenerado en vez de abandonarla -- pero con un límite, para no
    // reintentar el mismo fallo para siempre si el problema es estructural
    // (p.ej. un universo mal definido que siempre produce una serie vacía).
    const razonBase = resultado?.veredicto || "El backtest no produjo métricas completas (dsr/placebo) — sin evidencia suficiente para clasificar.";
    const intentos = experimento?.id ? await registrarIntentoFallidoDevelop(experimento.id) : null;
    if (experimento?.id && (intentos === null || intentos <= MAX_REINTENTOS_METRICAS_INCOMPLETAS)) {
      await actualizarEstadoExperimento(experimento.id, "PENDIENTE");
      await actualizarEstadoHipotesis(hipotesis.id, "DESIGNED");
      await actualizarCodigoSenal(experimento.id, { codigoSenal: null, desarrolloOk: false });
      const razon = `${razonBase} (fallo técnico, no un resultado real -- intento ${intentos ?? "?"}/${MAX_REINTENTOS_METRICAS_INCOMPLETAS}, se reintentará con código regenerado).`;
      if (resultado?.id) await actualizarClasificacionResultado(resultado.id, { clasificacion: null, razon });
      return { ok: true, clasificacion: null, razon, perfil: null, policy: null };
    }
    const razon = `${razonBase} (se agotaron ${MAX_REINTENTOS_METRICAS_INCOMPLETAS} reintentos técnicos sin producir un backtest real -- clasificada INCONCLUSIVE; re-diseñarla a mano la vuelve a poner en juego).`;
    await actualizarEstadoHipotesis(hipotesis.id, "INCONCLUSIVE");
    if (resultado?.id) await actualizarClasificacionResultado(resultado.id, { clasificacion: "INCONCLUSIVE", razon });
    return { ok: true, clasificacion: "INCONCLUSIVE", razon, perfil: null, policy: null };
  }

  const evaluacion = evaluarConPolicy({ metricas: m, direccionEsperada, perfil: "DISCOVERY" });
  const clasificacion = estadoPolicyAEstadoHipotesis(evaluacion.estado);

  await actualizarEstadoHipotesis(hipotesis.id, clasificacion);
  if (resultado?.id) {
    await actualizarClasificacionResultado(resultado.id, { clasificacion, razon: evaluacion.explicacion });
    await registrarEvaluacionPolicy({
      backtestResultId: resultado.id,
      hypothesisId: hipotesis.id,
      perfil: evaluacion.perfil,
      policyVersion: evaluacion.policyVersion,
      estado: evaluacion.estado,
      parametros: evaluacion.parametros,
      criteriosCumplidos: evaluacion.criteriosCumplidos,
      criteriosIncumplidos: evaluacion.criteriosIncumplidos,
      explicacion: evaluacion.explicacion,
      recomendacion: evaluacion.recomendacion,
    });
  }

  return {
    ok: true,
    clasificacion,
    razon: evaluacion.explicacion,
    perfil: evaluacion.perfil,
    policy: evaluacion,
  };
}

/** Re-evalúa un backtest_result ya corrido contra un perfil distinto
 *  (típicamente VALIDATION, una vez que una hipótesis ya pasó DISCOVERY)
 *  SIN tocar la clasificación original -- queda como una fila nueva en
 *  aqr.policy_evaluations, versionada y auditable, nunca una
 *  sobreescritura (ver blueprint Policy Engine, puntos 5 y 7). No cambia
 *  `hypotheses.estado` ni `backtest_results.clasificacion`: esos siguen
 *  reflejando la clasificación original de su primera evaluación. */
export async function reevaluarConPolicy({ hipotesis, resultado, config, perfil, confirmacionesOos }) {
  const m = resultado?.metricas;
  const direccionEsperada = config?.direccion_esperada === "negativa" ? "negativa" : "positiva";
  if (!m || typeof m.dsr !== "number" || typeof m.placebo_p_valor !== "number") {
    throw new Error("El backtest_result no tiene métricas completas (dsr/placebo) -- no se puede re-evaluar.");
  }
  const evaluacion = evaluarConPolicy({ metricas: m, direccionEsperada, perfil, confirmacionesOos });
  await registrarEvaluacionPolicy({
    backtestResultId: resultado.id,
    hypothesisId: hipotesis?.id ?? null,
    perfil: evaluacion.perfil,
    policyVersion: evaluacion.policyVersion,
    estado: evaluacion.estado,
    parametros: evaluacion.parametros,
    criteriosCumplidos: evaluacion.criteriosCumplidos,
    criteriosIncumplidos: evaluacion.criteriosIncumplidos,
    explicacion: evaluacion.explicacion,
    recomendacion: evaluacion.recomendacion,
  });
  return evaluacion;
}
