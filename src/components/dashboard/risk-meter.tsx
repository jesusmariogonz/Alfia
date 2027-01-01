import { calcularMedidor, NIVELES } from "@/lib/analytics/risk-meter";
import { RiskGauge } from "@/components/dashboard/risk-gauge";
import { getServerLocale, getServerT } from "@/i18n/server";

export async function RiskMeter() {
  const [locale, t] = await Promise.all([getServerLocale(), getServerT()]);
  const resultado = await calcularMedidor({ dias: 90, locale });

  const ETIQUETAS: Record<string, string> = {
    implicita: t("riskLabel.implicita"),
    realizada: t("riskLabel.realizada"),
    drawdown: t("riskLabel.drawdown"),
    correlacion: t("riskLabel.correlacion"),
    cola: t("riskLabel.cola"),
    estres: t("riskLabel.estres"),
  };

  if (!resultado.ok) {
    return (
      <div className="p-6">
        <p className="text-sm text-text-muted">
          {t("riskMeter.noDisponible").replace("{error}", resultado.error)}
        </p>
      </div>
    );
  }

  const nivel = NIVELES[resultado.nivelIndice];
  const dateLocale = locale === "en" ? "en-US" : "es-MX";
  const ultima = new Date(resultado.calculadoEn).toLocaleString(dateLocale, {
    timeZone: "America/Mexico_City",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const fechaDatos = new Date(`${resultado.historial[resultado.historial.length - 1]?.fecha ?? ""}T12:00:00Z`)
    .toLocaleDateString(dateLocale, { timeZone: "UTC", day: "numeric", month: "short" })
    .replace(".", "");

  return (
    <RiskGauge
      score={resultado.score}
      nivel={t(`riskLevel.${resultado.nivelIndice}`)}
      color={nivel.color}
      delta1d={resultado.delta1d}
      historial={resultado.historial}
      componentes={resultado.componentes}
      etiquetas={ETIQUETAS}
      faltantes={resultado.faltantes}
      metodo={resultado.metodo}
      aviso={resultado.aviso}
      ultima={`${ultima} (CDMX)`}
      fechaDatos={fechaDatos}
      labels={{
        titulo: t("riskGauge.titulo"),
        experimental: t("riskGauge.experimental"),
        vsAyer: t("riskGauge.vsAyer"),
        ultimosDias: t("riskGauge.ultimosDias").replace("{n}", String(resultado.historial.length)),
        ocultarDetalle: t("riskGauge.ocultarDetalle"),
        porQue: t("riskGauge.porQue"),
        sinDatos: t("riskGauge.sinDatos").replace("{lista}", resultado.faltantes.join(", ")),
        ultimaActualizacion: t("riskGauge.ultimaActualizacion"),
        datosAlCierre: t("riskGauge.datosAlCierre"),
        historial: t("riskGauge.historial").replace("{n}", String(resultado.historial.length)),
        ariaScore: t("riskGauge.ariaScore")
          .replace("{score}", String(resultado.score))
          .replace("{nivel}", t(`riskLevel.${resultado.nivelIndice}`)),
      }}
    />
  );
}
