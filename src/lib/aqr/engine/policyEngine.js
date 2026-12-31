/* ============================================================
   POLICY ENGINE v1.0 — separa "qué tan exigente soy" de "qué pasó en el
   backtest". Antes, cada hipótesis traía sus propios umbrales en la
   config que DESIGN escribe; con Policy Engine esos umbrales viven en un
   módulo aparte, versionado, que DESIGN no puede tocar -- así ninguna
   hipótesis puede, ni por accidente, aflojar su propio examen.

   Principio rector: ser permisivos al descubrir, rigurosos al validar.
   Tres perfiles en esta versión (DISCOVERY, VALIDATION, DEPLOYMENT). El
   perfil DEPLOYMENT (Fase 3 del roadmap de aplicación real) es el único
   que no se conforma con un solo backtest impecable: además de los
   umbrales numéricos más estrictos del laboratorio, exige un número
   mínimo de confirmaciones out-of-sample independientes (Fase 2,
   aqr.oos_confirmations, ver lib/aqr/engine/confirmarOos.js) con
   veredicto SE_SOSTIENE -- datos que de verdad nunca existieron cuando
   se diseñó la hipótesis ni cuando corrió su backtest original. Por eso
   evaluarConPolicy acepta `confirmacionesOos` como argumento opcional:
   si el perfil no las exige (DISCOVERY/VALIDATION), se ignora; si las
   exige (DEPLOYMENT) y no llegan, el criterio simplemente no se cumple
   -- nunca un PASS por defecto, nunca una "autorización" implícita a
   operar con capital real.

   VALIDATE llama a `evaluarConPolicy` y guarda el resultado rico en
   `aqr.policy_evaluations` (lib/aqr/db.js) -- nunca sobreescribe el
   `clasificacion`/`clasificacion_razon` histórico de `backtest_results`,
   que se queda como el registro original (ver blueprint FASE Policy
   Engine, punto 5 y 7). Cambiar un umbral de un perfil en el futuro crea
   una nueva POLICY_VERSION; las evaluaciones viejas conservan la versión
   con la que se corrieron.
   ============================================================ */

// 1.1.0 (2026-12-31, aprobado por el usuario): el criterio de DSR usa
// `dsr_v2` (Sharpe por periodo), porque `dsr` le pasaba el anualizado y se
// saturaba en 1. Los veredictos anteriores no se reescriben.
// 1.2.0: una reproducción fuera de muestra solo cuenta si es del código actual
// y su ventana no se solapa con otra ya contada.
export const POLICY_VERSION = "1.2.0";

export const ESTADOS_POLICY = ["PASS", "CONDITIONAL", "FAIL", "INSUFFICIENT_DATA"];

export const PERFILES = {
  DISCOVERY: {
    nombre: "DISCOVERY",
    objetivo: "Identificar anomalías y relaciones estadísticas potencialmente rentables, sin descartar pistas interesantes solo por ser tempranas.",
    dsr_umbral: 0.80,
    placebo_p_valor_umbral: 0.20,
    walkforward_consistencia_minima: 0.50,
    min_trades: 30, // se mide y documenta, no es determinante -- ver evaluarTrades
    min_profit_factor: 1.0,
  },
  VALIDATION: {
    nombre: "VALIDATION",
    objetivo: "Comprobar que la ventaja identificada es reproducible y no depende de condiciones particulares del backtest antes de invertir más investigación en la misma línea.",
    dsr_umbral: 0.9,
    placebo_p_valor_umbral: 0.1,
    walkforward_consistencia_minima: 0.6,
    min_trades: 50, // se mide y documenta, no es determinante -- ver evaluarTrades
    min_profit_factor: 1.1,
  },
  DEPLOYMENT: {
    nombre: "DEPLOYMENT",
    objetivo: "Autorizar que una hipótesis ya validada pase a operarse (hoy, papel sobre la cuenta demo de eToro -- Fase 4; nunca capital real sin autorización explícita aparte). El estándar más alto del laboratorio: ni el backtest más limpio alcanza por sí solo.",
    dsr_umbral: 0.95,
    placebo_p_valor_umbral: 0.05,
    walkforward_consistencia_minima: 0.75,
    min_trades: 50, // se mide y documenta, no es determinante -- ver evaluarTrades
    min_profit_factor: 1.2,
    // Único parámetro nuevo de este perfil: cuántas corridas de
    // confirmarOutOfSample() con veredicto SE_SOSTIENE hacen falta antes
    // de considerar la hipótesis reproducida de verdad. 2-3 porque una
    // sola confirmación todavía podría ser suerte de una ventana
    // particular -- igual que el propio backtest necesita walk-forward
    // por bloques, la confirmación necesita más de una observación
    // independiente antes de pesar como evidencia fuerte.
    reproducciones_oos_minimas: 2,
  },
};

function evaluarWalkforward(bloques, direccionEsperada) {
  const validos = (Array.isArray(bloques) ? bloques : []).filter((b) => typeof b.sharpe === "number");
  const mismoSigno = validos.filter((b) => (direccionEsperada === "positiva" ? b.sharpe > 0 : b.sharpe < 0)).length;
  const consistencia = validos.length > 0 ? mismoSigno / validos.length : null;
  return { validos: validos.length, mismoSigno, consistencia };
}

/** Trades/profit factor no existían antes de este Policy Engine -- los
 *  backtests históricos (corridos con una versión anterior de
 *  compute/modal/backtest.py) no los tienen en sus métricas guardadas.
 *  No se recalculan silenciosamente: cuando faltan, el criterio se marca
 *  explícitamente como "no evaluable" en vez de fallarlo o inventarlo.
 *
 *  `min_trades` se mide y se documenta pero NO es determinante (ver
 *  criteriosTradesOk más abajo): confirmado en vivo con AQR-011
 *  (GARCH-MIDAS, volatility targeting de ventana expansiva) que una
 *  estrategia legítima puede reestimar su exposición solo una vez por
 *  bloque walk-forward -- "pocos trades" ahí no mide sobreajuste, mide
 *  que la estrategia rebalancea lento por diseño, no por accidente.
 *  profit_factor sí se mantiene determinante: a diferencia del conteo de
 *  trades, mide directamente si la ventaja es rentable neta de costos,
 *  cualquiera sea la frecuencia de rebalanceo. */
function evaluarTrades(m, perfil) {
  if (typeof m.n_trades !== "number") {
    return { evaluable: false, pasaTrades: null, pasaProfitFactor: null };
  }
  const pasaTrades = m.n_trades >= perfil.min_trades;
  let pasaProfitFactor;
  if (m.n_trades === 0) {
    pasaProfitFactor = false; // sin operaciones, sin evidencia de ventaja
  } else if (m.profit_factor === null || m.profit_factor === undefined) {
    pasaProfitFactor = true; // n_trades > 0 y sin pérdidas -- ventaja no acotada
  } else {
    pasaProfitFactor = m.profit_factor >= perfil.min_profit_factor;
  }
  return { evaluable: true, pasaTrades, pasaProfitFactor };
}

/** Cuando DESIGN marcó config.comparacion.requerida (ver design.js/
 *  develop.js/backtest.py), la PREGUNTA REAL de la hipótesis no es "¿es
 *  rentable esta estrategia?" sino "¿el tratamiento pronostica mejor que
 *  el modelo base?" -- confirmado con AQR-011 (GARCH-MIDAS con
 *  sentimiento): pasó DSR/placebo/walk-forward sin que nadie hubiera
 *  corrido nunca el Diebold-Mariano que su propio diseño pedía contra
 *  GARCH sin sentimiento. A diferencia de n_trades, esto SÍ es
 *  determinante: si DESIGN pidió la comparación, un PASS sin ella no
 *  prueba lo que esta hipótesis necesita probar. Mismo umbral de
 *  significancia que el placebo del perfil (DISCOVERY tolerante,
 *  VALIDATION estricto) -- un solo lugar donde vive el rigor, igual que
 *  el resto del Policy Engine. */
function evaluarComparacion(m, perfil) {
  if (!m.comparacion_requerida) return { aplica: false };
  const comp = m.comparacion;
  if (!comp || comp.error || typeof comp.dm_p_valor !== "number") {
    return { aplica: true, evaluable: false, pasa: false, error: comp?.error || "El diseño requiere comparación (Diebold-Mariano) pero no se produjo ningún resultado." };
  }
  const pasa = comp.menor_error === "tratamiento" && comp.dm_p_valor <= perfil.placebo_p_valor_umbral;
  return { aplica: true, evaluable: true, pasa, comp };
}

/** Solo aplica cuando el perfil declara `reproducciones_oos_minimas`
 *  (hoy, únicamente DEPLOYMENT) -- `confirmacionesOos` son filas de
 *  aqr.oos_confirmations (ver lib/aqr/db.js, listConfirmacionesOos),
 *  cada una el resultado de correr el MISMO código de señal ya
 *  congelado sobre una ventana que nunca existió cuando se diseñó. Si
 *  el perfil no las pide, o nadie las pasó, el criterio simplemente no
 *  aplica -- nunca se asume reproducido algo que nadie confirmó. */
function evaluarReproduccionesOos(confirmacionesOos, perfil, huellaCodigo) {
  if (!perfil.reproducciones_oos_minimas) return { aplica: false };
  const exitosas = confirmacionesVigentes(confirmacionesOos, huellaCodigo).filter((c) => c.veredicto === "SE_SOSTIENE").length;
  const pasa = exitosas >= perfil.reproducciones_oos_minimas;
  return { aplica: true, evaluable: true, pasa, exitosas, requeridas: perfil.reproducciones_oos_minimas };
}

/** Las confirmaciones que de verdad son evidencia independiente: del mismo
 *  código que se está evaluando y sin fechas repetidas. Entre dos que se
 *  solapan vale la más reciente, aunque sea la que no se sostuvo. */
export function confirmacionesVigentes(confirmaciones, huellaCodigo) {
  const recientes = (Array.isArray(confirmaciones) ? confirmaciones : [])
    .filter((c) => c.veredicto !== "SIN_DATOS")
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const huella = huellaCodigo || recientes[0]?.metricas?.huella_codigo;
  const vigentes = [];
  for (const c of recientes) {
    if (!huella || c.metricas?.huella_codigo !== huella) continue;
    if (vigentes.some((v) => c.periodo_desde <= v.periodo_hasta && c.periodo_hasta >= v.periodo_desde)) continue;
    vigentes.push(c);
  }
  return vigentes;
}

/** @param {{metricas: object, direccionEsperada: string, perfil: "DISCOVERY"|"VALIDATION"|"DEPLOYMENT", confirmacionesOos?: object[]}} args */
export function evaluarConPolicy({ metricas: m, direccionEsperada, perfil: nombrePerfil, confirmacionesOos }) {
  const perfil = PERFILES[nombrePerfil];
  if (!perfil) throw new Error(`Perfil de Policy Engine desconocido: ${nombrePerfil}`);
  const direccion = direccionEsperada === "negativa" ? "negativa" : "positiva";

  if (!m || typeof m.dsr !== "number" || typeof m.placebo_p_valor !== "number") {
    return {
      estado: "INSUFFICIENT_DATA",
      perfil: perfil.nombre,
      policyVersion: POLICY_VERSION,
      parametros: perfil,
      resultados: m || null,
      criteriosCumplidos: [],
      criteriosIncumplidos: [],
      explicacion: "El backtest no produjo métricas completas (DSR/placebo) -- no hay evidencia suficiente para evaluar contra ningún perfil.",
      recomendacion: "Revisar por qué EXPERIMENT no generó métricas completas antes de volver a intentar.",
    };
  }

  // Corridas viejas sin dsr_v2 se evalúan con el dsr original y se dice así.
  // Si la medición corregida falló en una corrida nueva, el criterio no pasa.
  const corregido = typeof m.dsr_v2 === "number";
  const dsrUsado = corregido ? m.dsr_v2 : m.dsr;
  const pasaDsr = !m.error_mediciones_paralelas && dsrUsado >= perfil.dsr_umbral;
  const pasaPlacebo = m.placebo_p_valor <= perfil.placebo_p_valor_umbral;
  const direccionCorrecta = m.signo_observado === direccion;
  const wf = evaluarWalkforward(m.walkforward_bloques, direccion);
  const pasaWalkforward = wf.consistencia !== null && wf.consistencia >= perfil.walkforward_consistencia_minima;
  const trades = evaluarTrades(m, perfil);
  const comparacion = evaluarComparacion(m, perfil);
  const reproducciones = evaluarReproduccionesOos(confirmacionesOos, perfil, m.huella_codigo);

  const cumplidos = [];
  const incumplidos = [];
  const notaDsr = m.error_mediciones_paralelas
    ? `DSR no evaluable: falló la medición corregida (perfil ${perfil.nombre})`
    : `DSR${corregido ? " corregido" : " sin corregir (corrida anterior)"} ${dsrUsado} ${pasaDsr ? ">=" : "<"} umbral ${perfil.dsr_umbral} (perfil ${perfil.nombre})`;
  (pasaDsr ? cumplidos : incumplidos).push(notaDsr);
  const notaPlacebo = `placebo p=${m.placebo_p_valor} ${pasaPlacebo ? "<=" : ">"} umbral ${perfil.placebo_p_valor_umbral} (perfil ${perfil.nombre})`;
  (pasaPlacebo ? cumplidos : incumplidos).push(notaPlacebo);
  const notaDireccion = `dirección observada "${m.signo_observado}" ${direccionCorrecta ? "coincide" : "NO coincide"} con la esperada "${direccion}"`;
  (direccionCorrecta ? cumplidos : incumplidos).push(notaDireccion);
  const notaWf = wf.consistencia === null
    ? "walk-forward sin bloques válidos para medir consistencia"
    : `walk-forward ${wf.mismoSigno}/${wf.validos} bloques en la dirección esperada (${Math.round(wf.consistencia * 100)}% >= ${Math.round(perfil.walkforward_consistencia_minima * 100)}% requerido para ${perfil.nombre})`;
  (pasaWalkforward ? cumplidos : incumplidos).push(notaWf);

  if (trades.evaluable) {
    const notaTrades = `n_trades=${m.n_trades} ${trades.pasaTrades ? ">=" : "<"} mínimo ${perfil.min_trades} (perfil ${perfil.nombre})`;
    (trades.pasaTrades ? cumplidos : incumplidos).push(notaTrades);
    const notaPf = m.profit_factor === null
      ? `profit_factor no acotado (sin operaciones perdedoras de ${m.n_trades} trades) -- se cuenta como ventaja`
      : `profit_factor ${m.profit_factor} ${trades.pasaProfitFactor ? ">=" : "<"} mínimo ${perfil.min_profit_factor} (perfil ${perfil.nombre})`;
    (trades.pasaProfitFactor ? cumplidos : incumplidos).push(notaPf);
  }

  // min_trades se reporta arriba (cumplidos/incumplidos) pero no entra aquí --
  // no es determinante, solo profit_factor lo es (ver nota en evaluarTrades).
  const criteriosTradesOk = !trades.evaluable || trades.pasaProfitFactor;
  const notaTradesNoEvaluable = trades.evaluable
    ? null
    : "n_trades/profit_factor no disponibles en este backtest (corrió con una versión anterior de backtest.py) -- no se evaluaron ni se penalizaron.";

  if (comparacion.aplica) {
    const notaComparacion = !comparacion.evaluable
      ? `comparación estadística (Diebold-Mariano) requerida por el diseño pero no disponible -- ${comparacion.error}`
      : `Diebold-Mariano: ${comparacion.comp.menor_error === "tratamiento" ? "el tratamiento tiene menor error de pronóstico" : "el modelo base tiene menor o igual error de pronóstico que el tratamiento"} (p=${comparacion.comp.dm_p_valor} ${comparacion.pasa ? "<=" : ">"} umbral ${perfil.placebo_p_valor_umbral} del perfil ${perfil.nombre})`;
    (comparacion.pasa ? cumplidos : incumplidos).push(notaComparacion);
  }
  const comparacionOk = !comparacion.aplica || comparacion.pasa;

  if (reproducciones.aplica) {
    const notaReproducciones = `confirmaciones out-of-sample (Fase 2) con veredicto SE_SOSTIENE: ${reproducciones.exitosas} ${reproducciones.pasa ? ">=" : "<"} mínimo ${reproducciones.requeridas} (perfil ${perfil.nombre})`;
    (reproducciones.pasa ? cumplidos : incumplidos).push(notaReproducciones);
  }
  const reproduccionesOk = !reproducciones.aplica || reproducciones.pasa;

  let estado;
  if (!direccionCorrecta || (!pasaDsr && !pasaPlacebo)) {
    estado = "FAIL";
  } else if (pasaDsr && pasaPlacebo && pasaWalkforward && criteriosTradesOk && comparacionOk && reproduccionesOk) {
    estado = "PASS";
  } else {
    estado = "CONDITIONAL";
  }

  const recomendacion =
    estado === "PASS"
      ? perfil.nombre === "DISCOVERY"
        ? "Pasa el filtro de descubrimiento -- re-evaluar contra el perfil VALIDATION antes de considerar la ventaja confirmada."
        : perfil.nombre === "VALIDATION"
        ? "Pasa el filtro de validación -- antes de autorizar capital real (o paper trading, Fase 4), reunir al menos 2 confirmaciones out-of-sample (Fase 2) y re-evaluar contra el perfil DEPLOYMENT."
        : "Pasa el filtro más estricto del laboratorio (DEPLOYMENT), con reproducciones out-of-sample independientes -- autoriza avanzar a paper trading (cuenta demo), nunca directamente a capital real sin una autorización aparte."
      : estado === "CONDITIONAL"
      ? "Evidencia interesante pero con debilidades (ver criterios incumplidos) -- no autoriza inversión ni cuenta como validación estadística; seguir investigando la misma línea con más datos o un diseño más robusto antes de decidir."
      : estado === "FAIL"
      ? "Evidencia insuficiente o incompatible con la hipótesis -- no vale la pena seguir refinando esta parametrización exacta; considerar una hipótesis distinta."
      : "Sin evidencia suficiente para evaluar.";

  const explicacion = `${estado} contra el perfil ${perfil.nombre}: ${[...cumplidos, ...incumplidos].join("; ")}.${notaTradesNoEvaluable ? " " + notaTradesNoEvaluable : ""}`;

  return {
    estado,
    perfil: perfil.nombre,
    policyVersion: POLICY_VERSION,
    parametros: perfil,
    resultados: m,
    criteriosCumplidos: cumplidos,
    criteriosIncumplidos: incumplidos,
    explicacion,
    recomendacion,
  };
}

/** Mapea el estado nuevo (4 valores) al enum viejo de `hypotheses.estado`
 *  (CHECK constraint fijo en la base, ver lib/aqr/db.js) para que todo lo
 *  que ya lee VALIDATED/REJECTED/MIXED/INCONCLUSIVE -- backlog, Bitácora,
 *  UI, DECIDE -- siga funcionando exactamente igual, sin tocar ese
 *  contrato ni el ciclo de vida de la hipótesis. */
export function estadoPolicyAEstadoHipotesis(estadoPolicy) {
  return (
    { PASS: "VALIDATED", FAIL: "REJECTED", CONDITIONAL: "MIXED", INSUFFICIENT_DATA: "INCONCLUSIVE" }[estadoPolicy] ||
    "INCONCLUSIVE"
  );
}
