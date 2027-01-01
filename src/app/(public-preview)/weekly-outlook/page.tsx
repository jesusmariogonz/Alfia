import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function WeeklyOutlookPage() {
  return (
    <PulsoReportPage
      titulo="Weekly Outlook"
      descripcion="Qué vigilar antes de que arranque la semana: régimen de mercado, radar de corto y largo plazo. No es una predicción."
      tipo="weekly_outlook"
    />
  );
}
