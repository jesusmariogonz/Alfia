/* ============================================================
   Catálogo FIJO de series macro point-in-time disponibles para AQR,
   además de precio/volumen diario. DEBE coincidir exactamente con
   SERIES_DISPONIBLES en compute/modal/macro_data.py (no se puede
   compartir una sola constante entre JS y Python en este repo, así que
   hay que mantener los dos en sync a mano si se agrega o quita una
   serie).

   Usado por HYPOTHESIZE (para no descartar de entrada una hipótesis
   que sí se puede probar con esto) y DESIGN (para elegir series y
   validar contra código inventado por el LLM antes de guardar el
   config).
   ============================================================ */

/* Posicionamiento en futuros (reporte COT de la CFTC). DEBE coincidir con
   MERCADOS en compute/modal/cot_data.py. */
const MERCADOS_COT = {
  COT_SP500: "futuros del S&P 500",
  COT_NASDAQ100: "futuros del Nasdaq 100",
  COT_RUSSELL2000: "futuros del Russell 2000",
  COT_UST10Y: "bono del Tesoro a 10 años",
  COT_UST30Y: "bono del Tesoro a 30 años",
  COT_GOLD: "oro",
  COT_SILVER: "plata",
  COT_COPPER: "cobre",
  COT_WTI: "petróleo WTI",
  COT_NATGAS: "gas natural",
  COT_EUR: "euro",
  COT_JPY: "yen",
  COT_MXN: "peso mexicano",
  COT_VIX: "futuros del VIX",
};

export const SERIES_MACRO_DISPONIBLES = [
  ...Object.keys(MERCADOS_COT),
  "VIXCLS", "T10Y2Y", "T10Y3M", "DFF", "UNRATE", "CPIAUCSL", "INDPRO", "UMCSENT", "PAYEMS", "GDPC1",
  "FOMC_MANANA",
];

export const DESCRIPCION_SERIES_MACRO = {
  ...Object.fromEntries(Object.entries(MERCADOS_COT).map(([serie, mercado]) => [
    serie,
    `COT: posición neta de especuladores en ${mercado} entre el interés abierto (-1 a 1), semanal, disponible desde el lunes posterior a su publicación`,
  ])),
  VIXCLS: "Índice de volatilidad VIX (CBOE), diario",
  T10Y2Y: "Spread de tasas del Tesoro 10 años - 2 años, diario",
  T10Y3M: "Spread de tasas del Tesoro 10 años - 3 meses, diario",
  DFF: "Tasa de fondos federales efectiva, diaria",
  UNRATE: "Tasa de desempleo, mensual",
  CPIAUCSL: "Índice de precios al consumidor, mensual",
  INDPRO: "Índice de producción industrial, mensual",
  UMCSENT: "Índice de confianza del consumidor (U. Michigan), mensual",
  PAYEMS: "Nómina no agrícola, mensual",
  GDPC1: "PIB real (trimestral, dólares encadenados), se revisa varias veces por trimestre",
  FOMC_MANANA: "Calendario de la Fed: 1 si el SIGUIENTE día hábil hay decisión programada (2005-2027), 0 si no. Ya viene adelantada: úsala SIN shift -- un peso en el día con 1 entra a ese cierre y sale al cierre del día de la decisión",
};

/* Fundamentales por empresa (SEC EDGAR). DEBE coincidir con CAMPOS en
   compute/modal/fundamentales.py. */
export const DESCRIPCION_FUNDAMENTALES = {
  ingresos_ttm: "ingresos de los últimos 12 meses (USD); bancos y aseguradoras suelen no traerlo",
  utilidad_ttm: "utilidad neta de los últimos 12 meses (USD)",
  flujo_operativo_ttm: "flujo de efectivo de operación de los últimos 12 meses (USD)",
  activos: "activos totales (USD)",
  capital: "capital contable (USD); puede ser negativo",
  acciones: "acciones en circulación, ajustadas por splits: precios * acciones aproxima la capitalización",
  publicacion_resultados: "1 en la primera sesión en que el mercado conoció un anuncio de resultados, 0 los demás días",
};

export const FUNDAMENTALES_DISPONIBLES = Object.keys(DESCRIPCION_FUNDAMENTALES);

export const REGLAS_FUNDAMENTALES =
  "Solo para acciones individuales del S&P 500, 400 y 600 (nunca ETFs, cripto, FX ni México), hasta 500 por " +
  "experimento, con barras diarias o más largas, y desde 2011 en adelante. Cada dato existe desde el día hábil " +
  "posterior a su presentación ante la SEC. La lista de empresas es la actual (sesgo de supervivencia).";
