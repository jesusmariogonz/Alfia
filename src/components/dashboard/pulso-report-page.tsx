import Link from "next/link";
import { getUltimoPulsoReport, getContenidoLocalizado } from "@/lib/analytics/pulso-reports";
import { camposPorTipo, CAMPOS_TABLA } from "@/lib/analytics/pulso-campos";
import { EventoTable } from "@/components/dashboard/evento-table";
import type { EventoCalendario, PulsoReportTipo } from "@/types/database";
import { getServerLocale, getServerT } from "@/i18n/server";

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
  tipo,
}: {
  titulo: string;
  tipo: PulsoReportTipo;
}) {
  const locale = await getServerLocale();
  const t = await getServerT();
  const descripcion = t(`pulsoReport.${tipo}.descripcion`);
  const reporte = await getUltimoPulsoReport(tipo);
  const contenido = reporte ? await getContenidoLocalizado(reporte, locale) : null;
  const campos = camposPorTipo(t)[tipo];
  const clavesTabla = new Set(CAMPOS_TABLA[tipo] ?? []);

  const postura = (contenido as { postura?: NonNullable<typeof reporte>["postura"] } | null)?.postura ?? reporte?.postura;

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/" className="hover:underline">{t("home.marketPulse")}</Link> ·{" "}
        <Link href="/notas" className="hover:underline">{t("breadcrumb.notas")}</Link> · {titulo}
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">{titulo}</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">{descripcion}</p>

      {reporte ? (
        <div className="mt-6 flex flex-col gap-6">
          {campos.map(({ clave, etiqueta }) => {
            const valor = (contenido as Record<string, unknown>)[clave];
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

          {postura && (
            <div>
              <h2 className="font-display text-sm font-semibold text-text">{t("pulsoReport.postura.titulo")}</h2>
              <p className="mt-2 text-sm text-text">{postura.pregunta}</p>
              <p className="mt-2 text-sm text-data-up">{t("pulsoReport.aFavor")} {postura.aFavor}</p>
              <p className="mt-1 text-sm text-data-down">{t("pulsoReport.enContra")} {postura.enContra}</p>
            </div>
          )}

          <p className="text-xs text-text-muted">
            {t("pulsoReport.periodo")} {new Date(reporte.periodo_inicio).toLocaleDateString(locale === "en" ? "en-US" : "es-MX")} –{" "}
            {new Date(reporte.periodo_fin).toLocaleDateString(locale === "en" ? "en-US" : "es-MX")}.
          </p>
        </div>
      ) : (
        <p className="mt-6 text-sm text-text-muted">
          {t("pulsoReport.vacio")}
        </p>
      )}
    </div>
  );
}
