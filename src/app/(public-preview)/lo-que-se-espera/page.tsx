import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";
import { getServerT } from "@/i18n/server";

export default async function LoQueSeEsperaPage() {
  const t = await getServerT();
  return <PulsoReportPage titulo={t("periodic.loQueSeEspera")} tipo="lo_que_se_espera" />;
}
