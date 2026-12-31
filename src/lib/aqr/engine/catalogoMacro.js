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

export const SERIES_MACRO_DISPONIBLES = [
  "VIXCLS", "T10Y2Y", "T10Y3M", "DFF", "UNRATE", "CPIAUCSL", "INDPRO", "UMCSENT", "PAYEMS", "GDPC1",
  "FOMC_MANANA",
];

export const DESCRIPCION_SERIES_MACRO = {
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
