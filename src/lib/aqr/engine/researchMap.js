/* Mapa de investigación: direcciones cuantitativas, saturación, reparto de
   capacidad y lecciones de los fallos. Todo se calcula al leer a partir de lo
   ya registrado; no cambia veredictos. Módulo puro. */

import { wilson, dsrCorregido } from "./memoria.js";

/** El orden importa: gana la primera que aparezca en el texto. `datos` dice
 *  con honestidad qué se puede probar con lo que hay (precio, volumen,
 *  dividendos y unas series macro). */
export const DIRECCIONES = [
  { id: "ml_regimes", nombre: "Machine learning & regimes", re: /machine learning|aprendizaje autom|xgboost|lightgbm|random forest|neural|red neuronal|lstm|autoencoder|clustering|k-means|hidden markov|\bhmm\b|markov|change[- ]point|regime|régimen|regimen/i,
    datos: "testable", nota: "Needs long histories; complex models overfit easily." },
  { id: "stat_arb", nombre: "Statistical arbitrage", re: /cointegra|pairs? trading|\bpares\b|residual momentum|momentum residual|dispersion|dispersión|relative value|valor relativo|ornstein|statistical arbitrage|arbitraje estad/i,
    datos: "testable", nota: "Testable with daily prices on liquid assets." },
  { id: "volatility", nombre: "Volatility & options", re: /volatil|\bvix\b|garch|varianza|variance|semivari|jumps?\b|saltos|skew|term structure|estructura temporal|options?\b|opciones/i,
    datos: "partial", nota: "Realized volatility and VIX products only: no option chains, skew or implied surface." },
  { id: "microstructure", nombre: "Market microstructure", re: /liquidity|liquidez|spread|order (imbalance|flow|book)|subasta|auction|buying pressure|presión (compradora|vendedora)|cierre débil|cierre fuerte|weak[- ]close|close location|overnight|nocturn|volume|volumen|intraday|intradía/i,
    datos: "partial", nota: "Only price and volume bars: no order book, quotes or order imbalance." },
  { id: "behavioral", nombre: "Behavioral finance", re: /overreaction|sobrerreac|underreaction|infrarreac|crowd|atención|attention|behavio|conductual|herding|disposition|revers|contrarian|lottery|lotería/i,
    datos: "testable", nota: "Testable through price and volume proxies; no sentiment or news data." },
  { id: "cross_asset", nombre: "Cross-asset relationships", re: /cross[- ]asset|entre activos|spillover|derrame|lead[- ]lag|commodit|materias primas|\bfx\b|divisa|currenc|tasas|yield curve|curva de tasas|bonos|bond|etf flow|macro|inflaci|inflation|unemployment|desempleo/i,
    datos: "testable", nota: "Testable with ETFs, FX, futures and the macro series available." },
  { id: "momentum", nombre: "Momentum & trend", re: /momentum|impulso|tendencia|trend|breakout|moving average|media móvil|cruce de medias/i,
    datos: "testable", nota: "Testable; widely studied, so the bar for novelty is high." },
  { id: "calendar", nombre: "Calendar & seasonality", re: /estacional|seasonal|calendar|month[- ]end|calendario|fin de mes|turn[- ]of[- ]the|día de la semana|day[- ]of[- ]the[- ]week/i,
    datos: "testable", nota: "Testable; few independent observations per year." },
];

export const OTRA = { id: "other", nombre: "Carry, value & other", datos: "partial", nota: "Fundamentals only for S&P 1500 stocks (current members); no analyst estimates." };

export const texto = (h) => [h?.nombre, h?.descripcion, h?.fundamento].filter(Boolean).join(" ");

export function direccionDe(h) {
  const t = texto(h);
  return (DIRECCIONES.find((d) => d.re.test(t)) || OTRA).id;
}

/** Con qué etiqueta describir cuánto se ha exprimido una dirección. */
export function saturacion({ total, probadas, defendibles, maxVersiones }) {
  if (total === 0) return "Unexplored";
  if (probadas < 3) return "Barely explored";
  if (probadas >= 10 && defendibles === 0) return "Saturation risk";
  if (maxVersiones >= 4) return "Saturation risk";
  if (probadas >= 10) return "Well explored";
  return "Open";
}

/** @param {{nombre, descripcion, fundamento, probada: boolean, validada: boolean,
 *   defendible: boolean, raiz: number|string}[]} filas una por hipótesis */
export function mapaDirecciones(filas) {
  return [...DIRECCIONES, OTRA].map((d) => {
    const grupo = filas.filter((f) => direccionDe(f) === d.id);
    const probadas = grupo.filter((f) => f.probada);
    const defendibles = probadas.filter((f) => f.defendible).length;
    const lineas = new Map();
    for (const f of grupo) lineas.set(f.raiz, (lineas.get(f.raiz) || 0) + 1);
    const maxVersiones = Math.max(0, ...lineas.values());
    return {
      id: d.id, nombre: d.nombre, datos: d.datos, nota: d.nota,
      total: grupo.length, probadas: probadas.length,
      validadas: probadas.filter((f) => f.validada).length, defendibles,
      variantes: grupo.length - lineas.size, lineas: lineas.size,
      tasa: wilson(defendibles, probadas.length),
      estado: saturacion({ total: grupo.length, probadas: probadas.length, defendibles, maxVersiones }),
    };
  });
}

/* ---------- Reparto de capacidad ---------- */

export const REPARTO = [
  { id: "new", nombre: "New families", objetivo: 0.4 },
  { id: "documented", nombre: "Documented anomalies", objetivo: 0.25 },
  { id: "deepen", nombre: "Deepening promising signals", objetivo: 0.2 },
  { id: "models", nombre: "Models & nonlinear", objetivo: 0.15 },
];

const MODELOS = /machine learning|aprendizaje autom|xgboost|lightgbm|random forest|neural|red neuronal|lstm|autoencoder|clustering|k-means|hidden markov|\bhmm\b|gradient boost|regresión logística|logistic|non[- ]?linear|no lineal/i;

/** @param filas en orden de creación, con `version`, `deFuenteAcademica`. */
export function reparto(filas, ultimas = 20) {
  const vistas = {};
  const conBucket = filas.map((f) => {
    const dir = direccionDe(f);
    const previas = vistas[dir] || 0;
    vistas[dir] = previas + 1;
    const bucket = f.version > 1 ? "deepen" : MODELOS.test(texto(f)) ? "models" : previas < 3 ? "new" : f.deFuenteAcademica ? "documented" : "new";
    return bucket;
  });
  const recientes = conBucket.slice(-ultimas);
  const partes = REPARTO.map((r) => {
    const n = recientes.filter((b) => b === r.id).length;
    return { ...r, n, real: recientes.length ? n / recientes.length : 0 };
  });
  const falta = [...partes].sort((a, b) => b.objetivo - b.real - (a.objetivo - a.real))[0];
  return { muestra: recientes.length, partes, falta: recientes.length ? falta.id : "new" };
}

/* ---------- Lecciones de los fallos ---------- */

const MOTIVOS = [
  { id: "costs", titulo: "Costs erase the edge", consejo: "Trade less often or use a more liquid universe.", prueba: (m) => {
    const c = [...(m.sensibilidad_costos || [])].sort((a, b) => a.costo - b.costo);
    return c.length > 1 && c[0].sharpe > 0 && (m.sharpe_sin_ajustar ?? 0) <= 0;
  } },
  { id: "placebo", titulo: "Timing no better than chance", consejo: "The signal needs an economic reason, not another parameter.", prueba: (m) => typeof m.placebo_p_valor === "number" && m.placebo_p_valor > 0.2 },
  { id: "dsr", titulo: "Does not survive the overfitting test", consejo: "Fewer variants per idea and longer samples.", prueba: (m, frecuencia) => {
    const d = dsrCorregido(m, frecuencia);
    return d !== null && d.valor < 0.8;
  } },
  { id: "direction", titulo: "Effect went the wrong way", consejo: "Re-read the mechanism before testing a variation.", prueba: (m) => Boolean(m.signo_observado && m.direccion_esperada && m.signo_observado !== m.direccion_esperada) },
  { id: "unstable", titulo: "Unstable across periods", consejo: "Check whether it only works in one market regime.", prueba: (m) => {
    const b = (m.walkforward_bloques || []).filter((x) => typeof x.sharpe === "number");
    return b.length > 0 && b.filter((x) => x.sharpe > 0).length / b.length < 0.5;
  } },
];

/** @param {{nombre, descripcion, fundamento, metricas, frecuencia}[]} fallidas
 *  hipótesis rechazadas o mixtas con métricas (solo backtest original: las
 *  confirmaciones fuera de muestra no se usan para aprender). */
export function lecciones(fallidas) {
  const porMotivo = MOTIVOS.map(({ id, titulo, prueba, consejo }) => {
    const casos = fallidas.filter((f) => f.metricas && prueba(f.metricas, f.frecuencia));
    const porDireccion = {};
    for (const c of casos) porDireccion[direccionDe(c)] = (porDireccion[direccionDe(c)] || 0) + 1;
    const peor = Object.entries(porDireccion).sort((a, b) => b[1] - a[1])[0];
    const direccion = peor ? [...DIRECCIONES, OTRA].find((d) => d.id === peor[0]) : null;
    return { id, titulo, consejo, casos: casos.length, de: fallidas.length, masEn: direccion ? { nombre: direccion.nombre, casos: peor[1] } : null };
  });
  return porMotivo.filter((l) => l.casos > 0).sort((a, b) => b.casos - a.casos);
}

/* ---------- Filas comunes para el mapa, el reparto y las lecciones ---------- */

/** Validada y, con el DSR corregido de hoy, todavía por encima de los umbrales
 *  de DISCOVERY. Es más exigente que el veredicto guardado. */
export function esDefendible(estado, m, frecuencia) {
  if (estado !== "VALIDATED" || !m) return false;
  const dsr = dsrCorregido(m, frecuencia);
  const direccionOk = !m.direccion_esperada || !m.signo_observado || m.signo_observado === m.direccion_esperada;
  return Boolean(dsr && dsr.valor >= 0.8 && typeof m.placebo_p_valor === "number" && m.placebo_p_valor <= 0.2 && direccionOk);
}

/** @param hipotesis filas de aqr_hypotheses
 *  @param corridas {hypothesisId, metricas, frecuencia}: el último backtest real con métricas de cada una
 *  @param deAcademia ids de hipótesis cuya fuente es un paper */
export function filasDeInvestigacion(hipotesis, corridas, deAcademia = new Set()) {
  const porId = new Map(hipotesis.map((h) => [h.id, h]));
  const raiz = (h) => (h.parent_id && porId.has(h.parent_id) ? raiz(porId.get(h.parent_id)) : h.id);
  const corrida = new Map(corridas.map((c) => [c.hypothesisId, c]));
  return [...hipotesis]
    .sort((a, b) => a.id - b.id)
    .map((h) => {
      const c = corrida.get(h.id);
      return {
        id: h.id, codigo: h.codigo, nombre: h.nombre, descripcion: h.descripcion, fundamento: h.fundamento,
        estado: h.estado, version: h.version || 1, raiz: raiz(h),
        metricas: c?.metricas ?? null, frecuencia: c?.frecuencia ?? null,
        probada: Boolean(c), validada: h.estado === "VALIDATED",
        defendible: esDefendible(h.estado, c?.metricas, c?.frecuencia),
        deFuenteAcademica: deAcademia.has(h.id),
      };
    });
}
