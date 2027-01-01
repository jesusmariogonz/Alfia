import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function MonthlyReviewPage() {
  return (
    <PulsoReportPage
      titulo="Monthly Review"
      descripcion="Cambios estructurales del mes que acaba de cerrar, no un resumen semanal repetido."
      tipo="monthly_review"
      campos={[
        { clave: "resumen", etiqueta: "Resumen" },
        { clave: "marketRegime", etiqueta: "Market Regime" },
        { clave: "swing", etiqueta: "Swing" },
        { clave: "position", etiqueta: "Position" },
        { clave: "longTerm", etiqueta: "Thesis Tracker" },
        { clave: "queCambio", etiqueta: "Qué cambió" },
        { clave: "fuentesDatos", etiqueta: "Fuentes de datos" },
      ]}
    />
  );
}
