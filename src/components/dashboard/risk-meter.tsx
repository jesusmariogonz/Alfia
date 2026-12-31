import { calcularMedidor, NIVELES } from "@/lib/analytics/risk-meter";
import { InfoModal } from "@/components/ui/info-modal";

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

  return (
    <div className="p-6">
      <div className="flex items-center gap-2">
        <p className="text-sm font-medium text-text">Medidor de riesgo de mercado</p>
        <InfoModal title="¿Cómo se calcula?">
          <p>{resultado.metodo}</p>
          <p className="mt-2">{resultado.aviso}</p>
        </InfoModal>
      </div>

      <div className="mt-4 flex items-baseline gap-3">
        <span className="font-data text-4xl font-semibold" style={{ color: nivel.color }}>
          {resultado.score}
        </span>
        <span className="text-sm font-medium" style={{ color: nivel.color }}>
          {resultado.nivel}
        </span>
        <span className={`text-xs ${resultado.delta1d >= 0 ? "text-data-up" : "text-data-down"}`}>
          {resultado.delta1d >= 0 ? "+" : ""}
          {resultado.delta1d} vs. ayer
        </span>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2">
        <div
          className="h-full transition-all"
          style={{ width: `${resultado.score}%`, backgroundColor: nivel.color }}
        />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Object.entries(resultado.componentes).map(([k, c]) => (
          <div key={k} className="flex items-center justify-between gap-3 text-xs">
            <span className="text-text-muted">{ETIQUETAS[k] ?? k}</span>
            <span className="font-data text-text">{c ? `${c.score}` : "—"}</span>
          </div>
        ))}
      </div>

      {resultado.faltantes.length > 0 && (
        <p className="mt-3 text-xs text-text-muted">
          Sin datos hoy: {resultado.faltantes.join(", ")} — se excluyeron del cálculo.
        </p>
      )}
    </div>
  );
}
