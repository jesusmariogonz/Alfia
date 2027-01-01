import Link from "next/link";
import { getUltimoMarketRegimeReport, getMarketRegimeLocalizado } from "@/lib/analytics/market-regime";
import { getUltimoPulsoReport, getContenidoLocalizado } from "@/lib/analytics/pulso-reports";
import { proximaCorrida, formatProximaCorrida, type PulsoTipoSchedule } from "@/lib/analytics/pulso-schedule";
import type { PulsoReportTipo } from "@/types/database";
import { getServerLocale, getServerT } from "@/i18n/server";
import type { Locale } from "@/i18n/dictionaries";

const ACENTO: Record<PulsoTipoSchedule, string> = {
  market_regime: "#35e48f",
  weekly_review: "#38bdf8",
  weekly_outlook: "#a78bfa",
  monthly_review: "#f5bd4f",
  economia_semanal: "#fb923c",
  lo_que_se_espera: "#f472b6",
};

type TarjetaDef = {
  scheduleTipo: PulsoTipoSchedule;
  etiqueta: string;
  cuando: string;
  href: string;
  reporteTipo?: PulsoReportTipo;
};

function tarjetas(t: (key: string) => string): TarjetaDef[] {
  return [
    { scheduleTipo: "market_regime", etiqueta: t("pulsoCards.daily"), cuando: t("pulsoCards.when.market_regime"), href: "/" },
    { scheduleTipo: "weekly_review", etiqueta: t("periodic.weeklyReview"), cuando: t("pulsoCards.when.weekly_review"), href: "/weekly-review", reporteTipo: "weekly_review" },
    { scheduleTipo: "weekly_outlook", etiqueta: t("periodic.weeklyOutlook"), cuando: t("pulsoCards.when.weekly_outlook"), href: "/weekly-outlook", reporteTipo: "weekly_outlook" },
    { scheduleTipo: "monthly_review", etiqueta: t("periodic.monthlyReview"), cuando: t("pulsoCards.when.monthly_review"), href: "/monthly-review", reporteTipo: "monthly_review" },
    { scheduleTipo: "economia_semanal", etiqueta: t("pulsoCards.economiaSemanal"), cuando: t("pulsoCards.when.economia_semanal"), href: "/economia-semanal", reporteTipo: "economia_semanal" },
    { scheduleTipo: "lo_que_se_espera", etiqueta: t("pulsoCards.loQueSeEspera"), cuando: t("pulsoCards.when.lo_que_se_espera"), href: "/lo-que-se-espera", reporteTipo: "lo_que_se_espera" },
  ];
}

function tituloDe(tipo: PulsoTipoSchedule, contenido: Record<string, unknown> | null): string {
  if (!contenido) return "";
  const r = contenido as Record<string, string>;
  if (tipo === "lo_que_se_espera") return r.bajada ?? "";
  return r.resumen ?? "";
}

async function Tarjeta({ def, locale, t }: { def: TarjetaDef; locale: Locale; t: (key: string) => string }) {
  const proxima = formatProximaCorrida(proximaCorrida(def.scheduleTipo), locale);

  let fecha: string | null = null;
  let titulo = "";
  if (def.scheduleTipo === "market_regime") {
    const report = await getUltimoMarketRegimeReport();
    if (report) {
      fecha = report.report_date;
      const localizado = await getMarketRegimeLocalizado(report, locale);
      titulo = localizado.que_importo_hoy.split("\n")[0]?.slice(0, 140) ?? "";
    }
  } else if (def.reporteTipo) {
    const report = await getUltimoPulsoReport(def.reporteTipo);
    if (report) {
      fecha = report.periodo_inicio;
      const contenido = await getContenidoLocalizado(report, locale);
      titulo = tituloDe(def.scheduleTipo, contenido as Record<string, unknown>).slice(0, 140);
    }
  }

  if (!fecha) {
    return (
      <div className="card flex flex-col gap-1 p-4" style={{ borderTop: `3px solid ${ACENTO[def.scheduleTipo]}` }}>
        <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: ACENTO[def.scheduleTipo] }}>{def.etiqueta}</span>
        <span className="text-xs text-text-muted">{def.cuando}</span>
        <span className="mt-1 text-sm text-text-muted">{t("pulsoCards.comingSoon")}</span>
        <span className="mt-auto pt-2 text-[11px] text-text-muted">{t("pulsoCards.next")}: {proxima}</span>
      </div>
    );
  }

  return (
    <Link href={def.href} className="card card-hover flex flex-col gap-1 p-4" style={{ borderTop: `3px solid ${ACENTO[def.scheduleTipo]}` }}>
      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: ACENTO[def.scheduleTipo] }}>{def.etiqueta}</span>
      <span className="text-xs text-text-muted">{def.cuando}</span>
      {titulo && <p className="mt-1 text-sm leading-snug text-text">{titulo}</p>}
      <span className="text-[11px] text-text-muted">
        {new Date(`${fecha}T00:00:00Z`).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", { day: "numeric", month: "short", year: "numeric" })}
      </span>
      <span className="mt-auto pt-2 text-[11px] text-text-muted">{t("pulsoCards.next")}: {proxima}</span>
    </Link>
  );
}

export async function PulsoCards() {
  const locale = await getServerLocale();
  const t = await getServerT();
  const TARJETAS = tarjetas(t);

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title font-display text-lg font-semibold text-text">{t("pulsoCards.title")}</h2>
        <Link href="/notas" className="text-xs font-medium text-green-bright hover:underline">
          {t("pulsoCards.viewAllNotes")}
        </Link>
      </div>
      <p className="mt-1 text-sm text-text-muted">{t("pulsoCards.subtitle")}</p>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TARJETAS.map((def) => (
          <Tarjeta key={def.scheduleTipo} def={def} locale={locale} t={t} />
        ))}
      </div>
    </section>
  );
}
