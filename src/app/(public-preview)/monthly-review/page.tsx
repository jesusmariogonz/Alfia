import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function MonthlyReviewPage() {
  return (
    <PulsoReportPage
      titulo="Monthly Review"
      descripcion="Cambios estructurales del mes que acaba de cerrar, no un resumen semanal repetido."
      tipo="monthly_review"
    />
  );
}
