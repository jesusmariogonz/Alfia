import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function EconomiaSemanalPage() {
  return (
    <PulsoReportPage
      titulo="Lo más importante de esta semana"
      descripcion="La nota semanal de economía: qué pasó y qué significa, con la tensión real detrás del titular oficial."
      tipo="economia_semanal"
    />
  );
}
