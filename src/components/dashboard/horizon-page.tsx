import Link from "next/link";
import { getUltimoMarketRegimeReport, getMarketRegimeLocalizado } from "@/lib/analytics/market-regime";
import { getUltimoPulsoReport, getContenidoLocalizado } from "@/lib/analytics/pulso-reports";
import { HorizonteBloque } from "@/components/dashboard/horizonte-bloque";
import type { PulsoWeeklyContenido, PulsoMonthlyContenido } from "@/types/database";
import { getServerLocale, getServerT } from "@/i18n/server";

type HorizonteId = "swing" | "position" | "longTerm";

type HorizonteConfig = {
  horizonte: HorizonteId;
  campoDiario: "swing" | "position" | "long_term";
  /** Swing/Position: bloque extra con la narrativa general del día antes
   *  del campo específico. Long Term no lo usa (el campoDiario ya ES la
   *  vista estructural, sin narrativa genérica encima). */
  tituloContexto?: string;
  tituloDiario: string;
  tituloRadar: string;
  campoRadar: "swing" | "position" | "longTerm";
  /** Solo Long Term: además del Weekly Outlook, lee el Monthly Review. */
  tituloMensual?: string;
};

export async function HorizonPage({ horizonte, campoDiario, tituloContexto, tituloDiario, tituloRadar, campoRadar, tituloMensual }: HorizonteConfig) {
  const locale = await getServerLocale();
  const t = await getServerT();
  const titulo = t(`horizon.${horizonte}.label`);
  const descripcion = t(`horizonPage.${horizonte}.descripcion`);

  const [regime, weeklyOutlook, monthlyReview] = await Promise.all([
    getUltimoMarketRegimeReport(),
    getUltimoPulsoReport("weekly_outlook"),
    tituloMensual ? getUltimoPulsoReport("monthly_review") : Promise.resolve(null),
  ]);

  const [localizado, weeklyContenido, monthlyContenido] = await Promise.all([
    regime ? getMarketRegimeLocalizado(regime, locale) : Promise.resolve(null),
    weeklyOutlook
      ? (getContenidoLocalizado(weeklyOutlook, locale) as Promise<PulsoWeeklyContenido>)
      : Promise.resolve(undefined),
    monthlyReview
      ? (getContenidoLocalizado(monthlyReview, locale) as Promise<PulsoMonthlyContenido>)
      : Promise.resolve(undefined),
  ]);

  const fechaLarga = (fecha: string) =>
    new Date(`${fecha}T00:00:00Z`).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/" className="hover:underline">{t("home.marketPulse")}</Link> · {titulo}
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">{titulo}</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">{descripcion}</p>

      <div className="mt-6 flex flex-col gap-5">
        {tituloContexto && (
          <HorizonteBloque
            titulo={tituloContexto}
            fuente={regime ? fechaLarga(regime.report_date) : null}
            texto={localizado?.que_importo_hoy}
            vacio={t("horizonte.vacioContexto")}
          />
        )}
        <HorizonteBloque
          titulo={tituloDiario}
          fuente={regime ? fechaLarga(regime.report_date) : null}
          texto={localizado?.[campoDiario]}
          vacio={t("horizonte.vacioDiario").replace("{titulo}", tituloDiario)}
        />
        <HorizonteBloque
          titulo={tituloRadar}
          fuente={weeklyOutlook ? `${t("horizonte.semanaDel")} ${fechaLarga(weeklyOutlook.periodo_inicio)}` : null}
          texto={weeklyContenido?.[campoRadar]}
          vacio={t("horizonte.vacioRadar").replace("{titulo}", tituloRadar)}
        />
        {tituloMensual && (
          <HorizonteBloque
            titulo={tituloMensual}
            fuente={monthlyReview ? fechaLarga(monthlyReview.periodo_inicio) : null}
            texto={monthlyContenido?.longTerm}
            vacio={t("horizonte.vacioMensual").replace("{titulo}", tituloMensual)}
          />
        )}
      </div>
    </div>
  );
}
