import { getUltimoPulsoReport, getContenidoLocalizado } from "@/lib/analytics/pulso-reports";
import { EventoTable } from "@/components/dashboard/evento-table";
import type { PulsoWeeklyContenido, EventoCalendario } from "@/types/database";
import { getServerLocale, getServerT } from "@/i18n/server";

function renderBloque(valor: EventoCalendario[] | string) {
  if (typeof valor === "string") {
    // Compatibilidad con piezas publicadas antes de que esto fuera tabla.
    return (
      <div className="mt-2 flex flex-col gap-1.5 text-sm leading-relaxed text-text-muted">
        {valor.split("\n").filter(Boolean).map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>
    );
  }
  return <EventoTable filas={valor} />;
}

/** Calendario económico/resultados de la semana, tomado del Weekly Outlook
 *  más reciente -- igual que jgonzalez.app/pulso-mercado, que lo muestra
 *  debajo de The Three Horizons. */
export async function WeeklyCalendarSection() {
  const reporte = await getUltimoPulsoReport("weekly_outlook");
  if (!reporte) return null;

  const locale = await getServerLocale();
  const contenido = (await getContenidoLocalizado(reporte, locale)) as PulsoWeeklyContenido;
  if (!contenido.calendarioEconomico && !contenido.calendarioResultados) return null;
  const t = await getServerT();

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title font-display text-lg font-semibold text-text">
          {t("calendar.title")}
        </h2>
        <p className="text-xs text-text-muted">
          {t("calendar.weekOf")}{" "}
          {new Date(`${reporte.periodo_inicio}T00:00:00Z`).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", {
            day: "numeric",
            month: "long",
          })}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-6 md:grid-cols-2">
        {contenido.calendarioEconomico && (
          <div className="card overflow-x-auto p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-green-bright">
              {t("calendar.fedData")}
            </h3>
            {renderBloque(contenido.calendarioEconomico)}
          </div>
        )}
        {contenido.calendarioResultados && (
          <div className="card overflow-x-auto p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-green-bright">
              {t("calendar.earnings")}
            </h3>
            {renderBloque(contenido.calendarioResultados)}
          </div>
        )}
      </div>
    </section>
  );
}
