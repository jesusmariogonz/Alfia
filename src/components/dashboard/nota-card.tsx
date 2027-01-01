import Link from "next/link";
import { tituloDeNota, resumenDeNota, hrefDeNota } from "@/lib/analytics/nota-helpers";
import type { PulsoReport, PulsoReportTipo } from "@/types/database";

const GRADIENTE_POR_TIPO: Record<PulsoReportTipo, string> = {
  weekly_outlook: "from-blue-500/30 to-surface-2",
  weekly_review: "from-green-bright/30 to-surface-2",
  monthly_review: "from-purple-500/30 to-surface-2",
  economia_semanal: "from-amber-500/30 to-surface-2",
  lo_que_se_espera: "from-cyan-500/30 to-surface-2",
};

function fechaCorta(fecha: string): string {
  return new Date(`${fecha}T00:00:00Z`).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function NotaCard({ report }: { report: PulsoReport }) {
  const resumen = resumenDeNota(report);

  return (
    <li className="overflow-hidden rounded-lg border border-border bg-surface">
      <Link href={hrefDeNota(report)} className="flex h-full flex-col">
        <div className={`relative h-36 w-full bg-gradient-to-br ${GRADIENTE_POR_TIPO[report.tipo]}`}>
          {report.cover_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={report.cover_url} alt="" className="h-full w-full object-cover" />
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <h3 className="font-display text-sm font-semibold text-text">{tituloDeNota(report)}</h3>
          {resumen && <p className="line-clamp-3 text-sm text-text-muted">{resumen}</p>}
          <span className="mt-auto text-xs text-text-muted">
            {fechaCorta(report.periodo_inicio)} <span className="text-green-bright">→</span>
          </span>
        </div>
      </Link>
    </li>
  );
}
