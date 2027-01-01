import Link from "next/link";
import { getUltimoMarketRegimeReport } from "@/lib/analytics/market-regime";
import type { MarketRegimeScorecard } from "@/types/database";

const CONCEPTOS: Record<
  keyof MarketRegimeScorecard,
  { etiqueta: string; explicacion: string }
> = {
  trend: {
    etiqueta: "Trend",
    explicacion:
      "La dirección predominante de los precios en el marco de tiempo vigente. Se mide comparando el precio contra sus medias móviles (ej. de 50 y 200 días) y la pendiente de esas medias.",
  },
  breadth: {
    etiqueta: "Breadth",
    explicacion:
      "Qué tan generalizado está un movimiento del mercado, no solo qué tan grande. Se mide con la proporción de activos que suben contra los que bajan — un rally con amplitud débil depende de pocos activos y es más frágil.",
  },
  momentum: {
    etiqueta: "Momentum",
    explicacion:
      "La velocidad y aceleración del movimiento reciente de precios, no solo su dirección — si un movimiento se está acelerando, desacelerando o revirtiendo.",
  },
  volatility: {
    etiqueta: "Volatility",
    explicacion:
      "Qué tan grandes son las oscilaciones de precio, esperadas o recientes. Se mide típicamente con el VIX (la volatilidad implícita que el mercado de opciones está pagando).",
  },
  rates: {
    etiqueta: "Rates",
    explicacion:
      "La dirección de las tasas de interés de referencia. Se mide con el nivel y la pendiente de los rendimientos de bonos del Tesoro de EU — rendimientos al alza generalmente reflejan expectativas de tasas más altas o más inflación.",
  },
  usd: {
    etiqueta: "USD",
    explicacion:
      "La fortaleza del dólar estadounidense frente a otras divisas principales, medida con el índice DXY — un DXY al alza significa un dólar más fuerte en términos relativos.",
  },
};

const COLOR_SIMBOLO: Record<string, string> = {
  "↑": "text-data-up",
  "↓": "text-data-down",
  "→": "text-text-muted",
};

export async function MarketRegimeSection() {
  const report = await getUltimoMarketRegimeReport();

  if (!report) {
    return (
      <section>
        <h2 className="font-display text-lg font-medium text-text">Market Regime</h2>
        <p className="mt-3 text-sm text-text-muted">
          Todavía no se ha publicado el análisis de hoy. Vuelve más tarde.
        </p>
      </section>
    );
  }

  const dimensiones = Object.entries(report.scorecard) as [
    keyof MarketRegimeScorecard,
    MarketRegimeScorecard[keyof MarketRegimeScorecard],
  ][];

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-medium text-text">Qué importó hoy</h2>
        <p className="text-xs text-text-muted">
          {new Date(report.report_date).toLocaleDateString("es-MX", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
      </div>
      <div className="mt-3 flex flex-col gap-2 text-sm leading-relaxed text-text-muted">
        {report.que_importo_hoy.split("\n").filter(Boolean).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      <h3 className="mt-6 font-display text-sm font-medium uppercase tracking-wide text-text-muted">
        Market Regime
      </h3>
      <div className="mt-3 flex flex-wrap gap-2">
        {dimensiones.map(([clave, dim]) => (
          <details key={clave} className="group rounded-full border border-border px-3 py-1.5">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs">
              <span className="font-medium text-text">{CONCEPTOS[clave].etiqueta}</span>
              <span className={COLOR_SIMBOLO[dim.simbolo]}>{dim.simbolo}</span>
            </summary>
            <div className="mt-2 max-w-xs text-xs leading-relaxed text-text-muted">
              <p>{CONCEPTOS[clave].explicacion}</p>
              {dim.nota && <p className="mt-1 text-text">Hoy: {dim.nota}</p>}
            </div>
          </details>
        ))}
      </div>

      {(report.swing || report.position || report.long_term) && (
        <div className="mt-8">
          <h3 className="font-display text-sm font-medium uppercase tracking-wide text-text-muted">
            The Three Horizons
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { nombre: "Swing", span: "Días → Semanas", cuerpo: report.swing, href: "/swing" },
              { nombre: "Position", span: "Semanas → Meses", cuerpo: report.position, href: "/position" },
              { nombre: "Long Term", span: "Meses → Años", cuerpo: report.long_term, href: "/long-term" },
            ].map((h) => (
              <div key={h.nombre} className="flex flex-col rounded-lg border border-border p-4">
                <p className="font-display text-sm font-medium text-text">{h.nombre}</p>
                <p className="text-[11px] uppercase tracking-wide text-text-muted">{h.span}</p>
                {h.cuerpo ? (
                  <p className="mt-2 text-xs leading-relaxed text-text-muted">{h.cuerpo}</p>
                ) : (
                  <p className="mt-2 text-xs text-text-muted">Próximamente.</p>
                )}
                <Link
                  href={h.href}
                  className="mt-3 pt-1 text-xs font-medium text-green-bright hover:underline"
                >
                  Ver {h.nombre} completo →
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
