import type { PulsoReportTipo } from "@/types/database";

/** Campos de `contenido` a mostrar por tipo, en orden -- una sola fuente
 *  para las páginas individuales (weekly-outlook/page.tsx, etc.) y para
 *  el archivo (/notas/[tipo]/[periodo]), así no se desincronizan con los
 *  nombres de campo que de verdad publican los triggers. */
export const CAMPOS_POR_TIPO: Record<PulsoReportTipo, { clave: string; etiqueta: string }[]> = {
  weekly_outlook: [
    { clave: "resumen", etiqueta: "Resumen" },
    { clave: "marketRegime", etiqueta: "Market Regime" },
    { clave: "swing", etiqueta: "Swing" },
    { clave: "position", etiqueta: "Position" },
    { clave: "longTerm", etiqueta: "Long Term" },
    { clave: "queCambio", etiqueta: "Qué cambió" },
    { clave: "calendarioEconomico", etiqueta: "Calendario económico de la semana" },
    { clave: "calendarioResultados", etiqueta: "Reportes de resultados de la semana" },
    { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
  ],
  weekly_review: [
    { clave: "resumen", etiqueta: "Resumen" },
    { clave: "marketRegime", etiqueta: "Market Regime" },
    { clave: "swing", etiqueta: "Swing" },
    { clave: "position", etiqueta: "Position" },
    { clave: "longTerm", etiqueta: "Long Term" },
    { clave: "queCambio", etiqueta: "Qué cambió esta semana" },
    { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
  ],
  monthly_review: [
    { clave: "resumen", etiqueta: "Resumen" },
    { clave: "marketRegime", etiqueta: "Market Regime" },
    { clave: "swing", etiqueta: "Swing" },
    { clave: "position", etiqueta: "Position" },
    { clave: "longTerm", etiqueta: "Thesis Tracker" },
    { clave: "queCambio", etiqueta: "Qué cambió" },
    { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
  ],
  economia_semanal: [
    { clave: "resumen", etiqueta: "Resumen" },
    { clave: "panorama", etiqueta: "Panorama general" },
    { clave: "temasQueMovieron", etiqueta: "Temas que movieron el mercado" },
    { clave: "lecturaPersonal", etiqueta: "Lectura de la semana" },
    { clave: "conceptoTitulo", etiqueta: "Concepto de la semana" },
    { clave: "conceptoTexto", etiqueta: "" },
    { clave: "ideasClave", etiqueta: "Ideas clave" },
    { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
  ],
  lo_que_se_espera: [
    { clave: "bajada", etiqueta: "Resumen" },
    { clave: "proyecciones", etiqueta: "Proyecciones" },
    { clave: "conceptoTitulo", etiqueta: "Concepto de la semana" },
    { clave: "conceptoTexto", etiqueta: "" },
    { clave: "cierre", etiqueta: "" },
    { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
  ],
};

/** Claves de `contenido` que son tablas de eventos (EventoCalendario[])
 *  y se renderizan distinto (ver EventoTable), no como texto/bullets. */
export const CAMPOS_TABLA: Partial<Record<PulsoReportTipo, string[]>> = {
  weekly_outlook: ["calendarioEconomico", "calendarioResultados"],
  lo_que_se_espera: ["proyecciones"],
};
