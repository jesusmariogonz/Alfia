import type { PulsoReportTipo } from "@/types/database";

/** Campos de `contenido` a mostrar por tipo, en orden -- una sola fuente
 *  para las páginas individuales (weekly-outlook/page.tsx, etc.) y para
 *  el archivo (/notas/[tipo]/[periodo]), así no se desincronizan con los
 *  nombres de campo que de verdad publican los triggers. Las etiquetas
 *  se traducen con `t()` (ver src/i18n). */
export function camposPorTipo(
  t: (key: string) => string,
): Record<PulsoReportTipo, { clave: string; etiqueta: string }[]> {
  return {
    weekly_outlook: [
      { clave: "resumen", etiqueta: t("campo.resumen") },
      { clave: "marketRegime", etiqueta: "Market Regime" },
      { clave: "swing", etiqueta: "Swing" },
      { clave: "position", etiqueta: "Position" },
      { clave: "longTerm", etiqueta: "Long Term" },
      { clave: "queCambio", etiqueta: t("campo.queCambio") },
      { clave: "calendarioEconomico", etiqueta: t("campo.calendarioEconomico") },
      { clave: "calendarioResultados", etiqueta: t("campo.calendarioResultados") },
      { clave: "fuentesDatos", etiqueta: t("campo.fuentesDatos") },
    ],
    weekly_review: [
      { clave: "resumen", etiqueta: t("campo.resumen") },
      { clave: "marketRegime", etiqueta: "Market Regime" },
      { clave: "swing", etiqueta: "Swing" },
      { clave: "position", etiqueta: "Position" },
      { clave: "longTerm", etiqueta: "Long Term" },
      { clave: "queCambio", etiqueta: t("campo.queCambioSemana") },
      { clave: "fuentesDatos", etiqueta: t("campo.fuentesDatos") },
    ],
    monthly_review: [
      { clave: "resumen", etiqueta: t("campo.resumen") },
      { clave: "marketRegime", etiqueta: "Market Regime" },
      { clave: "swing", etiqueta: "Swing" },
      { clave: "position", etiqueta: "Position" },
      { clave: "longTerm", etiqueta: "Thesis Tracker" },
      { clave: "queCambio", etiqueta: t("campo.queCambio") },
      { clave: "fuentesDatos", etiqueta: t("campo.fuentesDatos") },
    ],
    economia_semanal: [
      { clave: "resumen", etiqueta: t("campo.resumen") },
      { clave: "panorama", etiqueta: t("campo.panoramaGeneral") },
      { clave: "temasQueMovieron", etiqueta: t("campo.temasQueMovieron") },
      { clave: "lecturaPersonal", etiqueta: t("campo.lecturaSemana") },
      { clave: "conceptoTitulo", etiqueta: t("campo.conceptoSemana") },
      { clave: "conceptoTexto", etiqueta: "" },
      { clave: "ideasClave", etiqueta: t("campo.ideasClave") },
      { clave: "fuentesDatos", etiqueta: t("campo.fuentesDatos") },
    ],
    lo_que_se_espera: [
      { clave: "bajada", etiqueta: t("campo.resumen") },
      { clave: "proyecciones", etiqueta: t("campo.proyecciones") },
      { clave: "conceptoTitulo", etiqueta: t("campo.conceptoSemana") },
      { clave: "conceptoTexto", etiqueta: "" },
      { clave: "cierre", etiqueta: "" },
      { clave: "fuentesDatos", etiqueta: t("campo.fuentesDatos") },
    ],
  };
}

/** Claves de `contenido` que son tablas de eventos (EventoCalendario[])
 *  y se renderizan distinto (ver EventoTable), no como texto/bullets. */
export const CAMPOS_TABLA: Partial<Record<PulsoReportTipo, string[]>> = {
  weekly_outlook: ["calendarioEconomico", "calendarioResultados"],
  lo_que_se_espera: ["proyecciones"],
};
