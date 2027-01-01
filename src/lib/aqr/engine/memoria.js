/* ============================================================
   Memoria estadística -- una fila por hipótesis, resultado continuo y
   tasas de éxito por familia con su incertidumbre.
   ------------------------------------------------------------
   Todo se calcula al leer, sin escribir nada: ni veredictos ni estados
   cambian. La "etiqueta en paralelo" usa el DSR con unidades
   consistentes y NO es el veredicto de VALIDATE.

   Módulo puro (sin base de datos) para poder probarlo solo.
   ============================================================ */

import { construirFeatures } from "./heuristicasFeatures.js";
import { PERFILES } from "./policyEngine.js";

/* ---------- Normal estándar ---------- */

export function normalCdf(x) {
  // erfc de Chebyshev (error relativo < 1.2e-7).
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.5 * z);
  const erfc = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? 1 - erfc / 2 : erfc / 2;
}

export function normalInv(p) {
  // Bisección: se llama pocas veces y no hace falta más.
  let lo = -10, hi = 10;
  for (let i = 0; i < 80; i++) {
    const m = (lo + hi) / 2;
    if (normalCdf(m) < p) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

/** DSR corregido. Si el backtest ya lo midió (`dsr_v2`) se usa tal cual;
 *  si es una corrida vieja se APROXIMA con asimetría 0, curtosis 3 y sin
 *  corrección por autocorrelación, y se marca como aproximado. */
export function dsrCorregido(m, frecuencia = "diaria") {
  if (!m) return null;
  if (typeof m.dsr_v2 === "number") return { valor: m.dsr_v2, aproximado: false };
  const sharpe = m.sharpe_sin_ajustar;
  const n = m.n_dias_eval || m.n_dias;
  if (typeof sharpe !== "number" || !(n >= 10)) return null;
  // Las corridas viejas no guardan cuántos periodos hay por año.
  if (frecuencia === "horaria") return null;
  const sr = sharpe / Math.sqrt(252);
  const sigma = Math.sqrt((1 + 0.5 * sr * sr) / (n - 1));
  const k = Math.max(Math.trunc(m.n_pruebas_usado_dsr || 1), 1);
  let esperado = 0;
  if (k > 1) {
    const g = 0.5772156649;
    esperado = sigma * ((1 - g) * normalInv(1 - 1 / k) + g * normalInv(1 - 1 / (k * Math.E)));
  }
  return { valor: Math.round(normalCdf((sr - esperado) / sigma) * 1e4) / 1e4, aproximado: true };
}

/** 1/0 con los umbrales DISCOVERY pero sobre el DSR corregido; null si
 *  la corrida no es informativa. */
export function etiquetaParalela(m, frecuencia) {
  const dsr = dsrCorregido(m, frecuencia);
  if (!dsr || typeof m.placebo_p_valor !== "number") return null;
  const perfil = PERFILES.DISCOVERY;
  const direccionOk = !m.direccion_esperada || !m.signo_observado || m.signo_observado === m.direccion_esperada;
  return dsr.valor >= perfil.dsr_umbral && m.placebo_p_valor <= perfil.placebo_p_valor_umbral && direccionOk ? 1 : 0;
}

/* ---------- Familia y tipo de falla (heurísticas de texto) ---------- */

// El orden importa: gana la primera familia que aparezca.
const FAMILIAS = [
  ["estacionalidad", /estacional|seasonal|calendar|month[- ]end|calendario|fin de mes|turn[- ]of[- ]the|overnight|nocturn|día de la semana/i],
  ["reversión", /revers|reversal|sobrerreacc|contrarian|pairs?\b|cointegra|ornstein/i],
  ["momentum y tendencia", /momentum|impulso|tendencia|trend|breakout|media móvil|cruce de medias|moving average/i],
  ["volatilidad", /volatil|\bvix\b|garch|varianza|variance|risk parity|paridad de riesgo/i],
  ["carry, valor y dividendos", /carry|dividend|yield|\bvalor\b|value/i],
  ["macro y regímenes", /macro|régimen|regimen|regime|curva de tasas|desempleo|unemployment|inflaci|inflation|markov/i],
];

export function clasificarFamilia(texto) {
  const t = texto || "";
  return FAMILIAS.find(([, re]) => re.test(t))?.[0] || "otra";
}

const FALLAS = [
  ["datos_no_disponibles", /no devolvió datos|no hay suficientes datos|config incompleta|729 días/i],
  ["serie_vacia_o_corta", /vacía, sin varianza o demasiado corta/i],
  ["comparacion", /comparar_pronostico|comparación/i],
  ["codigo_rechazado", /rechazado por el sandbox/i],
  ["salida_invalida", /no devolvió un DataFrame/i],
  ["codigo_ejecucion", /falló al ejecutarse/i],
  ["tiempo_o_computo", /timeout|timed out|cancel|job de cómputo|modal|fetch failed/i],
];

export function clasificarFalla(texto) {
  return FALLAS.find(([, re]) => re.test(texto || ""))?.[0] || "otra";
}

/** Solo lo que se sabe antes de correr el backtest. */
export function variablesPrevias({ config, textoHipotesis }) {
  const f = construirFeatures({ config, metricas: null, textoHipotesis });
  delete f.walkforward_bloques_n;
  delete f.n_trades;
  delete f.vol_anualizada;
  return f;
}

/* ---------- Incertidumbre ---------- */

/** Intervalo de Wilson al 95% para una proporción. */
export function wilson(exitos, n, z = 1.959964) {
  if (!n) return { tasa: null, bajo: null, alto: null };
  const p = exitos / n;
  const d = 1 + (z * z) / n;
  const centro = (p + (z * z) / (2 * n)) / d;
  const margen = (z / d) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { tasa: p, bajo: Math.max(0, centro - margen), alto: Math.min(1, centro + margen) };
}

// Cuántas hipótesis "imaginarias" a la tasa global pesan en cada familia.
const PESO_PREVIO = 8;

// Mínimo de hipótesis históricas en la misma combinación ex-ante para
// que el triage se anime a recomendar saltar el backtest -- con menos
// casos que esto no hay evidencia, solo falta de datos, y nunca se
// bloquea por falta de datos.
export const TRIAGE_MIN_MUESTRA = 10;
// El triage solo recomienda saltar si, incluso en el escenario MÁS
// optimista compatible con el histórico (el extremo alto del intervalo
// de Wilson), la tasa de éxito seguiría pareciendo baja. Deliberadamente
// conservador: es preferible gastar un backtest de más que descartar a
// ciegas una idea que sí tenía una oportunidad real.
export const TRIAGE_UMBRAL_ALTO = 0.10;

/** Triage ex-ante: antes de gastar DEVELOP+EXPERIMENT (código LLM +
 *  cómputo real) en una hipótesis recién diseñada, compara sus
 *  variables ex-ante (variablesPrevias() -- nunca algo que dependa de
 *  haber corrido ya el backtest) contra el histórico de hipótesis que
 *  compartieron exactamente la misma combinación de es_trade_level y
 *  usa_ml_complejo, las dos variables con la correlación más clara
 *  encontrada hasta ahora con el resultado final (ver nota en
 *  heuristicasFeatures.js sobre el hallazgo de 2026-12-29, y la familia
 *  de stop-loss en cripto -- AQR-093 y sus 4 versiones -- como caso
 *  real que nunca pasó de MIXED con exactamente esta combinación).
 *
 *  Nunca usa el propio intervalo (sesgo de muestra pequeña) como única
 *  señal: exige TRIAGE_MIN_MUESTRA casos informativos en la misma
 *  combinación antes de considerar "saltar", y aun así solo lo
 *  recomienda si el extremo alto del intervalo de Wilson -- el
 *  escenario más favorable posible dado el dato que hay -- ya es bajo.
 *  Es deliberadamente asimétrico: falla hacia "continuar" siempre que
 *  la evidencia sea ambigua o escasa.
 *
 * @param {{es_trade_level: number, usa_ml_complejo: number}} candidato
 *   variablesPrevias() de la hipótesis recién diseñada.
 * @param {object[]} hipotesisHistoricas el array `hipotesis` que
 *   devuelve construirMemoria() (cada una con su propio
 *   variablesPrevias y etiquetaParalela ya calculados). */
export function evaluarTriageExAnte(candidato, hipotesisHistoricas) {
  const mismaCombinacion = (hipotesisHistoricas || []).filter(
    (h) =>
      h.etiquetaParalela !== null &&
      h.variablesPrevias &&
      h.variablesPrevias.es_trade_level === candidato.es_trade_level &&
      h.variablesPrevias.usa_ml_complejo === candidato.usa_ml_complejo
  );
  const n = mismaCombinacion.length;
  const exitos = mismaCombinacion.reduce((a, h) => a + h.etiquetaParalela, 0);
  const { tasa, alto } = wilson(exitos, n);
  const evidenciaSuficiente = n >= TRIAGE_MIN_MUESTRA;
  const recomendacion = evidenciaSuficiente && alto !== null && alto <= TRIAGE_UMBRAL_ALTO ? "saltar" : "continuar";
  return {
    recomendacion,
    n,
    exitos,
    tasa,
    altoIntervalo: alto,
    combinacion: { es_trade_level: candidato.es_trade_level, usa_ml_complejo: candidato.usa_ml_complejo },
  };
}

/** @param {object[]} corridas filas de listFilasMemoria(), de la más vieja
 *  a la más nueva. */
export function construirMemoria(corridas) {
  const porHipotesis = new Map();
  const fallas = {};
  for (const c of corridas) {
    let h = porHipotesis.get(c.hipotesis_id);
    if (!h) {
      h = { hipotesisId: c.hipotesis_id, codigo: c.codigo, estado: c.estado, corridas: 0, informativas: 0,
            etiquetas: new Set(), variantes: new Set(), ultima: null, primeraFecha: null };
      porHipotesis.set(c.hipotesis_id, h);
    }
    h.corridas += 1;
    const frecuencia = c.config?.frecuencia;
    const etiqueta = c.metricas ? etiquetaParalela(c.metricas, frecuencia) : null;
    if (etiqueta === null) {
      const tipo = clasificarFalla(c.veredicto);
      fallas[tipo] = (fallas[tipo] || 0) + 1;
      continue;
    }
    h.informativas += 1;
    h.etiquetas.add(etiqueta);
    h.variantes.add(c.metricas.huella_codigo || `experimento-${c.experiment_id}`);
    h.primeraFecha ||= c.created_at;
    h.ultima = c;
  }

  const hipotesis = [...porHipotesis.values()].map((h) => {
    const texto = h.ultima ? [h.ultima.nombre, h.ultima.descripcion, h.ultima.fundamento].filter(Boolean).join(" ") : "";
    const m = h.ultima?.metricas;
    const frecuencia = h.ultima?.config?.frecuencia;
    const dsr = m ? dsrCorregido(m, frecuencia) : null;
    return {
      hipotesisId: h.hipotesisId,
      codigo: h.codigo,
      estado: h.estado,
      familia: h.ultima ? clasificarFamilia(texto) : null,
      corridas: h.corridas,
      corridasInformativas: h.informativas,
      variantes: h.variantes.size,
      etiquetasContradictorias: h.etiquetas.size > 1,
      primeraFecha: h.primeraFecha,
      etiquetaParalela: m ? etiquetaParalela(m, frecuencia) : null,
      dsrGuardado: m?.dsr ?? null,
      dsrCorregido: dsr?.valor ?? null,
      dsrAproximado: dsr?.aproximado ?? null,
      placebo: m?.placebo_p_valor ?? null,
      sharpe: m?.sharpe_sin_ajustar ?? null,
      excesoSharpe: m?.referencia?.exceso_sharpe ?? null,
      regimen: m?.regimen ?? null,
      variablesPrevias: h.ultima ? variablesPrevias({ config: h.ultima.config, textoHipotesis: texto }) : null,
    };
  });

  const informativas = hipotesis.filter((h) => h.etiquetaParalela !== null);
  const exitos = informativas.reduce((a, h) => a + h.etiquetaParalela, 0);
  const global = { n: informativas.length, exitos, ...wilson(exitos, informativas.length) };
  const familias = [...new Set(informativas.map((h) => h.familia))].map((familia) => {
    const grupo = informativas.filter((h) => h.familia === familia);
    const k = grupo.reduce((a, h) => a + h.etiquetaParalela, 0);
    return {
      familia, n: grupo.length, exitos: k, ...wilson(k, grupo.length),
      tasaAjustada: (k + PESO_PREVIO * (global.tasa || 0)) / (grupo.length + PESO_PREVIO),
    };
  }).sort((a, b) => b.n - a.n);

  return { totalCorridas: corridas.length, global, familias, fallas, hipotesis };
}

/** Modelo en sombra (JSON de compute/modal/validacion.py). */
export function evaluarLogistica(modeloTexto, features) {
  const m = JSON.parse(modeloTexto);
  if (m.tipo !== "logistica") throw new Error(`tipo de modelo desconocido: ${m.tipo}`);
  const lineal = m.features.reduce(
    (a, nombre, i) => a + m.coeficientes[i] * ((Number(features[nombre]) || 0) - m.media[i]) / m.escala[i],
    m.intercepto
  );
  return 1 / (1 + Math.exp(-lineal));
}
