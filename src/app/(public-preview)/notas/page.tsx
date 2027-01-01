import Link from "next/link";
import { listarPulsoReports } from "@/lib/analytics/pulso-reports";
import { NotaCard } from "@/components/dashboard/nota-card";
import { getServerT } from "@/i18n/server";

export default async function NotasPage() {
  const [reportes, t] = await Promise.all([listarPulsoReports(60), getServerT()]);

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/" className="hover:underline">{t("home.marketPulse")}</Link> · {t("breadcrumb.notas")}
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">{t("notas.titulo")}</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        {t("notas.descripcion")}
      </p>

      {reportes.length ? (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {reportes.map((r) => (
            <NotaCard key={r.id} report={r} />
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-text-muted">{t("notas.vacio")}</p>
      )}
    </div>
  );
}
