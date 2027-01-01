import { PulsoReportPage } from "@/components/dashboard/pulso-report-page";
import { getServerT } from "@/i18n/server";

export default async function EconomiaSemanalPage() {
  const t = await getServerT();
  return <PulsoReportPage titulo={t("periodic.economiaSemanal")} tipo="economia_semanal" />;
}
