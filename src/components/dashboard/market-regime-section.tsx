import Link from "next/link";
import { getUltimoMarketRegimeReport, getMarketRegimeLocalizado } from "@/lib/analytics/market-regime";
import type { MarketRegimeScorecard } from "@/types/database";
import { getServerLocale, getServerT } from "@/i18n/server";

function conceptos(t: (key: string) => string): Record<
  keyof MarketRegimeScorecard,
  { etiqueta: string; explicacion: string }
> {
  return {
    trend: { etiqueta: t("regime.trend.label"), explicacion: t("regime.trend.desc") },
    breadth: { etiqueta: t("regime.breadth.label"), explicacion: t("regime.breadth.desc") },
    momentum: { etiqueta: t("regime.momentum.label"), explicacion: t("regime.momentum.desc") },
    volatility: { etiqueta: t("regime.volatility.label"), explicacion: t("regime.volatility.desc") },
    rates: { etiqueta: t("regime.rates.label"), explicacion: t("regime.rates.desc") },
    usd: { etiqueta: t("regime.usd.label"), explicacion: t("regime.usd.desc") },
  };
}

const COLOR_SIMBOLO: Record<string, string> = {
  "↑": "text-data-up",
  "↓": "text-data-down",
  "→": "text-text-muted",
};

export async function MarketRegimeSection() {
  const report = await getUltimoMarketRegimeReport();
  const locale = await getServerLocale();
  const t = await getServerT();
  const CONCEPTOS = conceptos(t);

  if (!report) {
    return (
      <section>
        <h2 className="section-title font-display text-lg font-semibold text-text">{t("regime.title")}</h2>
        <p className="mt-3 text-sm text-text-muted">{t("regime.empty")}</p>
      </section>
    );
  }

  const localizado = await getMarketRegimeLocalizado(report, locale);

  const dimensiones = Object.entries(report.scorecard) as [
    keyof MarketRegimeScorecard,
    MarketRegimeScorecard[keyof MarketRegimeScorecard],
  ][];

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title font-display text-lg font-semibold text-text">{t("regime.whatMattered")}</h2>
        <p className="text-xs text-text-muted">
          {new Date(report.report_date).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
      </div>
      <div className="card mt-3 flex flex-col gap-2 p-5 text-sm leading-relaxed text-text">
        {localizado.que_importo_hoy.split("\n").filter(Boolean).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      <h3 className="mt-6 font-display text-sm font-medium uppercase tracking-wide text-text-muted">
        {t("regime.marketRegime")}
      </h3>
      <div className="mt-3 flex flex-wrap gap-2">
        {dimensiones.map(([clave, dim]) => (
          <details key={clave} className="group rounded-full border border-border bg-surface-2 px-3 py-1.5">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs">
              <span className="font-medium text-text">{CONCEPTOS[clave].etiqueta}</span>
              <span className={COLOR_SIMBOLO[dim.simbolo]}>{dim.simbolo}</span>
            </summary>
            <div className="mt-2 max-w-xs text-xs leading-relaxed text-text-muted">
              <p>{CONCEPTOS[clave].explicacion}</p>
              {dim.nota && <p className="mt-1 text-text">{t("regime.today")}: {localizado.scorecard_notas?.[clave] ?? dim.nota}</p>}
            </div>
          </details>
        ))}
      </div>

      {(localizado.swing || localizado.position || localizado.long_term) && (
        <div className="mt-8">
          <h3 className="font-display text-sm font-medium uppercase tracking-wide text-text-muted">
            {t("regime.threeHorizons")}
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { nombre: t("horizon.swing.label"), span: t("horizon.swing.desc"), cuerpo: localizado.swing, href: "/swing" },
              { nombre: t("horizon.position.label"), span: t("horizon.position.desc"), cuerpo: localizado.position, href: "/position" },
              { nombre: t("horizon.longTerm.label"), span: t("horizon.longTerm.desc"), cuerpo: localizado.long_term, href: "/long-term" },
            ].map((h) => (
              <div key={h.nombre} className="card flex flex-col p-4">
                <p className="font-display text-sm font-medium text-text">{h.nombre}</p>
                <p className="text-[11px] uppercase tracking-wide text-text-muted">{h.span}</p>
                {h.cuerpo ? (
                  <p className="mt-2 text-xs leading-relaxed text-text-muted">{h.cuerpo}</p>
                ) : (
                  <p className="mt-2 text-xs text-text-muted">{t("regime.comingSoon")}</p>
                )}
                <Link
                  href={h.href}
                  className="mt-3 pt-1 text-xs font-medium text-green-bright hover:underline"
                >
                  {t("regime.viewFull").replace("{horizon}", h.nombre)}
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
