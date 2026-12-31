import { calcularMedidor, NIVELES } from "@/lib/analytics/risk-meter";
import { RiskGauge } from "@/components/dashboard/risk-gauge";

const ETIQUETAS: Record<string, string> = {
  implicita: "Volatilidad implícita",
  realizada: "Volatilidad realizada",
  drawdown: "Caída desde máximos",
  correlacion: "Correlación entre activos",
  cola: "Riesgo de cola",
  estres: "Estrés de mercado",
};

export async function RiskMeter() {
  const resultado = await calcularMedidor({ dias: 90 });

  if (!resultado.ok) {
    return (
      <div className="p-6">
        <p className="text-sm text-text-muted">
          Medidor de riesgo no disponible por ahora: {resultado.error}
        </p>
      </div>
    );
  }

  const nivel = NIVELES[resultado.nivelIndice];
  const ultima = new Date(resultado.calculadoEn).toLocaleString("es-MX", {
    timeZone: "America/Mexico_City",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const fechaDatos = new Date(`${resultado.historial[resultado.historial.length - 1]?.fecha ?? ""}T12:00:00Z`)
    .toLocaleDateString("es-MX", { timeZone: "UTC", day: "numeric", month: "short" })
    .replace(".", "");

  return (
    <RiskGauge
      score={resultado.score}
      nivel={nivel.nombre}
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
    />
  );
}
