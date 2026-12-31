import Link from "next/link";

export function PulsoBanners() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Link
        href="/research"
        className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5 transition-colors hover:bg-surface-2"
      >
        <span className="text-xs font-medium uppercase tracking-wide text-gold">
          Autonomous Quant Researcher
        </span>
        <p className="font-display text-lg font-semibold text-text">AQR</p>
        <p className="text-sm text-text-muted">
          El investigador cuantitativo autónomo de Alfia: formula hipótesis, las
          prueba con rigor estadístico (Sharpe deflactado, placebo, walk-forward)
          y acumula lo aprendido en un modelo propio.
        </p>
        <span className="mt-auto text-sm font-medium text-green-bright">
          Entrar al laboratorio →
        </span>
      </Link>

      <Link
        href="/research/bitacora"
        className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5 transition-colors hover:bg-surface-2"
      >
        <span className="text-xs font-medium uppercase tracking-wide text-green-bright">
          The Quantitative Experiment
        </span>
        <p className="font-display text-lg font-semibold text-text">Trading Algorítmico</p>
        <p className="text-sm text-text-muted">
          Backtesting, paper trading diario y gestión de riesgo de un sistema de
          inversión sistemático — resultados reales, auditables, sin dinero real
          todavía.
        </p>
        <span className="mt-auto text-sm font-medium text-green-bright">
          Ver la bitácora →
        </span>
      </Link>
    </div>
  );
}
