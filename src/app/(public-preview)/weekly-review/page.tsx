import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function WeeklyReviewPage() {
  return (
    <PulsoReportPage
      titulo="Weekly Review"
      descripcion="Qué ocurrió realmente durante la semana que cierra, con más detalle que un reporte diario."
      tipo="weekly_review"
    />
  );
}
