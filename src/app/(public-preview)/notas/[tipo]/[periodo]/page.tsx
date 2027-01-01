import Link from "next/link";
import { notFound } from "next/navigation";
import { getPulsoReportPorPeriodo, getContenidoLocalizado } from "@/lib/analytics/pulso-reports";
import { tituloDeNota } from "@/lib/analytics/nota-helpers";
import { camposPorTipo, CAMPOS_TABLA } from "@/lib/analytics/pulso-campos";
import { EventoTable } from "@/components/dashboard/evento-table";
import type { EventoCalendario, PulsoReportTipo } from "@/types/database";
import { getServerLocale, getServerT } from "@/i18n/server";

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

  const [reporte, locale, t] = await Promise.all([
    getPulsoReportPorPeriodo(tipo as PulsoReportTipo, periodo),
    getServerLocale(),
    getServerT(),
  ]);
  if (!reporte) notFound();

  const contenido = await getContenidoLocalizado(reporte, locale);
  const campos = camposPorTipo(t)[reporte.tipo];
  const clavesTabla = new Set(CAMPOS_TABLA[reporte.tipo] ?? []);

  const postura = (contenido as { postura?: typeof reporte.postura } | null)?.postura ?? reporte?.postura;

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/" className="hover:underline">{t("home.marketPulse")}</Link> ·{" "}
        <Link href="/notas" className="hover:underline">{t("breadcrumb.notas")}</Link>
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">{tituloDeNota(reporte, locale, t)}</h1>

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
    </div>
  );
}
