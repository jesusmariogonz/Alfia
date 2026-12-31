import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function WeeklyReviewPage() {
  return (
    <PulsoReportPage
      titulo="Weekly Review"
      descripcion="Qué ocurrió realmente durante la semana que cierra, con más detalle que un reporte diario."
      tipo="weekly_review"
      campos={[
        { clave: "resumen", etiqueta: "Resumen" },
        { clave: "marketRegime", etiqueta: "Market Regime" },
        { clave: "swing", etiqueta: "Swing" },
        { clave: "position", etiqueta: "Position" },
        { clave: "longTerm", etiqueta: "Long Term" },
        { clave: "queCambio", etiqueta: "Qué cambió esta semana" },
        { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
      ]}
    />
  );
}
