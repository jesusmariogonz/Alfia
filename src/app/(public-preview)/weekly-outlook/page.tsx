import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function WeeklyOutlookPage() {
  return (
    <PulsoReportPage
      titulo="Weekly Outlook"
      descripcion="Qué vigilar antes de que arranque la semana: régimen de mercado, radar de corto y largo plazo. No es una predicción."
      tipo="weekly_outlook"
      campos={[
        { clave: "resumen", etiqueta: "Resumen" },
        { clave: "marketRegime", etiqueta: "Market Regime" },
        { clave: "swing", etiqueta: "Swing" },
        { clave: "position", etiqueta: "Position" },
        { clave: "longTerm", etiqueta: "Long Term" },
        { clave: "queCambio", etiqueta: "Qué cambió" },
        { clave: "calendarioEconomico", etiqueta: "Calendario económico de la semana" },
        { clave: "calendarioResultados", etiqueta: "Reportes de resultados de la semana" },
        { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
      ]}
    />
  );
}
