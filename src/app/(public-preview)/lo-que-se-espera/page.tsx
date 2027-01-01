import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";

export default function LoQueSeEsperaPage() {
  return (
    <PulsoReportPage
      titulo="Lo que se espera esta semana"
      descripcion="Proyecciones verificables para la semana que arranca, contrastables después contra lo que realmente pasó."
      tipo="lo_que_se_espera"
    />
  );
}
