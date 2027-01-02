import Link from "next/link";
import { tituloDeNota, resumenDeNota, hrefDeNota } from "@/lib/analytics/nota-helpers";
import type { PulsoReport, PulsoReportTipo } from "@/types/database";
import { getServerLocale, getServerT } from "@/i18n/server";

const GRADIENTE_POR_TIPO: Record<PulsoReportTipo, string> = {
  weekly_outlook: "from-blue-500/30 to-surface-2",
  weekly_review: "from-green-bright/30 to-surface-2",
  monthly_review: "from-purple-500/30 to-surface-2",
  economia_semanal: "from-amber-500/30 to-surface-2",
  lo_que_se_espera: "from-cyan-500/30 to-surface-2",
};

export async function NotaCard({ report }: { report: PulsoReport }) {
  const [locale, t] = await Promise.all([getServerLocale(), getServerT()]);
  const contenido = locale === "en" && report.contenido_en ? report.contenido_en : report.contenido;
  const resumen = resumenDeNota({ ...report, contenido }).replaceAll("**", "");

  const fechaCorta = (fecha: string): string =>
    new Date(`${fecha}T00:00:00Z`).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  return (
    <li className="overflow-hidden rounded-lg border border-border bg-surface">
      <Link href={hrefDeNota(report)} className="flex h-full flex-col">
        <div className={`relative w-full bg-gradient-to-br ${report.cover_url ? "aspect-video" : "h-2"} ${GRADIENTE_POR_TIPO[report.tipo]}`}>
          {report.cover_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={report.cover_url} alt="" className="h-full w-full object-cover" />
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <h3 className="font-display text-sm font-semibold text-text">{tituloDeNota(report, locale, t)}</h3>
          {resumen && <p className="line-clamp-3 text-sm text-text-muted">{resumen}</p>}
          <span className="mt-auto text-xs text-text-muted">
            {fechaCorta(report.periodo_inicio)} <span className="text-green-bright">→</span>
          </span>
        </div>
      </Link>
    </li>
  );
}
