import Link from "next/link";
import { notFound } from "next/navigation";
import { getPulsoReportPorPeriodo } from "@/lib/analytics/pulso-reports";
import { tituloDeNota } from "@/lib/analytics/nota-helpers";
import { CAMPOS_POR_TIPO, CAMPOS_TABLA } from "@/lib/analytics/pulso-campos";
import { EventoTable } from "@/components/dashboard/evento-table";
import type { EventoCalendario, PulsoReportTipo } from "@/types/database";

const TIPOS_VALIDOS = new Set<PulsoReportTipo>([
  "weekly_outlook",
  "weekly_review",
  "monthly_review",
  "economia_semanal",
  "lo_que_se_espera",
]);

function renderCampo(valor: unknown): React.ReactNode {
  if (Array.isArray(valor)) {
    return (
      <ul className="list-disc space-y-1 pl-5">
        {valor.map((item, i) => (
          <li key={i}>{String(item)}</li>
        ))}
      </ul>
    );
  }
  return String(valor)
    .split("\n")
    .filter(Boolean)
    .map((p, i) => <p key={i}>{p}</p>);
}

export default async function NotaDetallePage({
  params,
}: {
  params: Promise<{ tipo: string; periodo: string }>;
}) {
  const { tipo, periodo } = await params;
  if (!TIPOS_VALIDOS.has(tipo as PulsoReportTipo)) notFound();

  const reporte = await getPulsoReportPorPeriodo(tipo as PulsoReportTipo, periodo);
  if (!reporte) notFound();

  const campos = CAMPOS_POR_TIPO[reporte.tipo];
  const clavesTabla = new Set(CAMPOS_TABLA[reporte.tipo] ?? []);

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/" className="hover:underline">Market Pulse</Link> ·{" "}
        <Link href="/notas" className="hover:underline">Notas</Link>
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">{tituloDeNota(reporte)}</h1>

      {reporte.cover_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={reporte.cover_url}
          alt=""
          className="mt-4 aspect-[3/1] w-full rounded-lg border border-border object-cover"
        />
      )}

      <div className="mt-6 flex flex-col gap-6">
        {campos.map(({ clave, etiqueta }) => {
          const contenido = reporte.contenido as Record<string, unknown>;
          const valor = contenido[clave];
          if (!valor || (Array.isArray(valor) && !valor.length)) return null;
          return (
            <div key={clave}>
              {etiqueta && <h2 className="font-display text-sm font-semibold text-text">{etiqueta}</h2>}
              <div className="mt-2 flex flex-col gap-2 text-sm leading-relaxed text-text">
                {clavesTabla.has(clave) && Array.isArray(valor) ? (
                  <EventoTable filas={valor as EventoCalendario[]} />
                ) : (
                  renderCampo(valor)
                )}
              </div>
            </div>
          );
        })}

        {reporte.postura && (
          <div>
            <h2 className="font-display text-sm font-semibold text-text">Postura</h2>
            <p className="mt-2 text-sm text-text">{reporte.postura.pregunta}</p>
            <p className="mt-2 text-sm text-data-up">A favor: {reporte.postura.aFavor}</p>
            <p className="mt-1 text-sm text-data-down">En contra: {reporte.postura.enContra}</p>
          </div>
        )}

        <p className="text-xs text-text-muted">
          Periodo {new Date(reporte.periodo_inicio).toLocaleDateString("es-MX")} –{" "}
          {new Date(reporte.periodo_fin).toLocaleDateString("es-MX")}.
        </p>
      </div>
    </div>
  );
}
