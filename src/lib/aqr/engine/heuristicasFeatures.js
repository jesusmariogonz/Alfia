/* ============================================================
   Heurísticas compartidas de normalización/derivación de features --
   usadas tanto por DESIGN (al congelar un experimento nuevo) como por
   el Learning Engine (lib/aqr/engine/learning.js), para que la MISMA
   lógica limpie tanto los experimentos que se diseñen de aquí en
   adelante como los 40+ ya existentes en la base, sin esperar a que
   se re-corran.

   Ninguna de estas heurísticas es perfecta -- son texto libre escrito
   por un LLM, no un campo estructurado -- pero son deterministas,
   documentadas, y mejor que la alternativa de antes (tratar una frase
   completa como una categoría de un solo caso, o no capturar la
   complejidad/dominio del todo). Si una hipótesis se clasifica mal en
   un caso puntual, el costo es una fila de entrenamiento ruidosa, no
   un veredicto equivocado -- el Policy Engine nunca usa nada de este
   archivo para clasificar un resultado, solo el Learning Engine para
   aprender patrones agregados.
   ============================================================ */

export const FRECUENCIAS_VALIDAS = ["horaria", "diaria", "semanal", "quincenal", "mensual", "trimestral"];

/** Reduce cualquier valor de "frecuencia" (ya sea la palabra limpia que
 *  DESIGN debería producir, o una frase larga de una corrida vieja
 *  anterior a que esto se exigiera) a una sola categoría de
 *  FRECUENCIAS_VALIDAS. Sin esto, cada frase distinta es una categoría
 *  de un solo caso para el one-hot del Learning Engine -- cero señal. */
export function normalizarFrecuencia(valorCrudo) {
  const cruda = typeof valorCrudo === "string" ? valorCrudo.trim() : "";
  const normalizada = cruda.toLowerCase();
  if (FRECUENCIAS_VALIDAS.includes(normalizada)) return normalizada;
  const encontrada = FRECUENCIAS_VALIDAS.find((f) => new RegExp(`\\b${f}`, "i").test(cruda));
  return encontrada || "diaria";
}

const SUFIJOS_FX = /=X$/i;
const SUFIJOS_FUTUROS = /=F$/i;
const SUFIJO_CRIPTO = /-USD$/i;
const SUFIJO_MX = /\.MX$/i;
// ETFs frecuentes en los universos que AQR ya ha diseñado (índices,
// sectoriales, renta fija, commodities, volatilidad, internacional) --
// no es exhaustiva, es la lista de lo que de hecho ha aparecido.
const ETFS_CONOCIDOS = new Set([
  "SPY", "QQQ", "IWM", "DIA", "VTI", "VOO",
  "EFA", "EEM", "FXI", "EWW", "VWO", "VEA",
  "TLT", "IEF", "SHY", "LQD", "HYG", "AGG", "BND",
  "GLD", "SLV", "DBC", "USO", "UNG",
  "VNQ", "VXX", "SVXY", "UVXY",
  "XLF", "XLK", "XLE", "XLV", "XLY", "XLP", "XLI", "XLB", "XLU", "XLRE", "XLC",
]);

/** Clasifica el dominio de activo del universo congelado por DESIGN, a
 *  partir de los propios tickers (no hay un campo "dominio" explícito
 *  en el config hoy). Devuelve la categoría mayoritaria del universo,
 *  o "mixto" si ninguna domina con claridad -- no inventa certeza que
 *  el dato no tiene. */
export function derivarDominioActivo(universo) {
  const tickers = Array.isArray(universo) ? universo.filter((t) => typeof t === "string") : [];
  if (tickers.length === 0) return "desconocido";

  const conteo = { fx: 0, commodity: 0, cripto: 0, mx: 0, etf: 0, equity: 0 };
  for (const t of tickers) {
    if (SUFIJOS_FX.test(t)) conteo.fx++;
    else if (SUFIJOS_FUTUROS.test(t)) conteo.commodity++;
    else if (SUFIJO_CRIPTO.test(t)) conteo.cripto++;
    else if (SUFIJO_MX.test(t)) conteo.mx++;
    else if (ETFS_CONOCIDOS.has(t.toUpperCase())) conteo.etf++;
    else conteo.equity++;
  }

  const total = tickers.length;
  const [mejorCategoria, mejorConteo] = Object.entries(conteo).sort((a, b) => b[1] - a[1])[0];
  // "domina con claridad" = más de 70% del universo en una sola categoría;
  // si no, es un universo genuinamente mixto (ej. equity + ETFs de renta
  // fija en la misma canasta) y se etiqueta como tal en vez de forzar una.
  return mejorConteo / total > 0.7 ? mejorCategoria : "mixto";
}

// Términos que indican que la hipótesis involucra un modelo con
// capacidad de ajuste real (no solo una regla de umbral/z-score/regla
// aritmética simple) -- exactamente el tipo de complejidad que el
// análisis de 2026-12-29 encontró correlacionada con peores resultados.
const TERMINOS_MODELO_COMPLEJO = [
  "xgboost", "tabnet", "lightgbm", "random forest", "bosque aleatorio",
  "autoencoder", "autocodificador", "red neuronal", "neural network",
  "ensamble", "ensemble", "machine learning", "aprendizaje automático",
  "regresión logística", "clasificador", "gradient boosting",
  "deep learning", "lstm", "transformer", "svm",
  "máquina de soporte vectorial", "k-means", "clustering", "hiperparámetro",
  "logistic regression", "classifier", "support vector", "hyperparameter",
];

/** Heurística binaria de complejidad de modelo, a partir del texto de
 *  la hipótesis (nombre + descripción + fundamento) -- no del código
 *  generado, que a veces se descarta en una falla técnica y no siempre
 *  queda disponible. Una mención explícita de estas técnicas en la
 *  hipótesis misma es la señal más confiable y barata que ya existe
 *  para cada fila, sin depender de parsear código Python. */
const PATRON_ML_ABREVIADO = /\bml\b/i;

export function derivarComplejidadModelo(textoHipotesis) {
  const texto = textoHipotesis || "";
  if (PATRON_ML_ABREVIADO.test(texto)) return 1;
  const textoMinuscula = texto.toLowerCase();
  return TERMINOS_MODELO_COMPLEJO.some((termino) => textoMinuscula.includes(termino)) ? 1 : 0;
}

// Términos que indican una estrategia de eventos discretos (entra/sale
// en fechas distintas, holding period variable) en vez de un peso
// recalculado de forma independiente cada día -- la distinción que
// causó el bug de DEVELOP documentado en research-notes/2026-12-29.md.
const TERMINOS_TRADE_LEVEL = [
  "entrada y salida", "entrada/salida", "señal de entrada", "señal de salida",
  "stop-loss", "stop loss", "take-profit", "take profit", "trailing stop",
  "cruce de umbral", "periodo de holding", "holding period",
  "tiempo máximo en posición", "umbral de entrada", "umbral de salida",
  "mantiene la posición hasta",
  "entry and exit", "entry/exit", "entry signal", "exit signal", "threshold crossing",
  "maximum time in position", "entry threshold", "exit threshold", "holds the position until",
];

/** Heurística binaria: ¿la hipótesis describe trades discretos
 *  (entrada/salida con holding variable) en vez de un peso vectorizado
 *  recalculado cada día? Mismo principio que derivarComplejidadModelo:
 *  texto de la hipótesis, no código, porque siempre está disponible. */
export function derivarEsTradeLevel(textoHipotesis) {
  const texto = (textoHipotesis || "").toLowerCase();
  return TERMINOS_TRADE_LEVEL.some((termino) => texto.includes(termino)) ? 1 : 0;
}

/** Núcleo de la featurización, separado de featurizar() para que
 *  ciclo.js pueda construir el MISMO vector de features para una
 *  predicción en vivo (diagnóstico post-EXPERIMENT, ver
 *  predecirModelo.js) sin pasar por el JOIN de entrenamiento. OJO:
 *  walkforward_bloques_n/n_trades/vol_anualizada dependen de `metricas`
 *  -- es decir, NO existen hasta que el backtest real ya corrió. Esto
 *  significa que el modelo nunca puede usarse para "triage" ANTES de
 *  gastar el backtest (como se planteó originalmente) -- solo como
 *  diagnóstico en paralelo al veredicto real de VALIDATE, descubierto
 *  al construir esta pieza (2026-12-30), no al proponerla. */
export function construirFeatures({ config, metricas, textoHipotesis }) {
  const m = metricas || {};
  const cfg = config || {};
  const universo = Array.isArray(cfg.universo) ? cfg.universo : [];
  const parametros = cfg.parametros && typeof cfg.parametros === "object" ? cfg.parametros : {};
  const seriesMacro = Array.isArray(cfg.series_macro) ? cfg.series_macro : [];

  return {
    n_universo: universo.length,
    frecuencia: normalizarFrecuencia(cfg.frecuencia),
    dominio_activo: derivarDominioActivo(universo),
    usa_ml_complejo: derivarComplejidadModelo(textoHipotesis || ""),
    es_trade_level: derivarEsTradeLevel(textoHipotesis || ""),
    tiene_macro: seriesMacro.length > 0 ? 1 : 0,
    n_series_macro: seriesMacro.length,
    comparacion_requerida: cfg?.comparacion?.requerida ? 1 : 0,
    n_parametros: Object.keys(parametros).length,
    walkforward_bloques_n: Array.isArray(m.walkforward_bloques) ? m.walkforward_bloques.length : 0,
    costo_transaccion_pct: typeof cfg.costo_transaccion_pct === "number" ? cfg.costo_transaccion_pct : null,
    slippage_pct: typeof cfg.slippage_pct === "number" ? cfg.slippage_pct : null,
    n_trades: typeof m.n_trades === "number" ? m.n_trades : null,
    vol_anualizada: typeof m.vol_anualizada === "number" ? m.vol_anualizada : null,
  };
}
