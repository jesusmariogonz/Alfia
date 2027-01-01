import Link from "next/link";
import { getUltimoPulsoReport } from "@/lib/analytics/pulso-reports";
import { CAMPOS_POR_TIPO, CAMPOS_TABLA } from "@/lib/analytics/pulso-campos";
import { EventoTable } from "@/components/dashboard/evento-table";
import type { EventoCalendario, PulsoReportTipo } from "@/types/database";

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

export async function PulsoReportPage({
  titulo,
  descripcion,
  tipo,
}: {
  titulo: string;
  descripcion: string;
  tipo: PulsoReportTipo;
}) {
  const reporte = await getUltimoPulsoReport(tipo);
  const campos = CAMPOS_POR_TIPO[tipo];
  const clavesTabla = new Set(CAMPOS_TABLA[tipo] ?? []);

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/" className="hover:underline">Market Pulse</Link> ·{" "}
        <Link href="/notas" className="hover:underline">Notas</Link> · {titulo}
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">{titulo}</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">{descripcion}</p>

      {reporte ? (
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
      ) : (
        <p className="mt-6 text-sm text-text-muted">
          Todavía no se ha publicado esta pieza. Vuelve más tarde.
        </p>
      )}
    </div>
  );
}
