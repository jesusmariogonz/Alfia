/* The headline indicators of one backtest: value, definition, context and
   what it means, each read from the stored measurements. */

import type { Metrics } from "@/lib/aqr/ui/model";
import { dsrOf, dsrText, dsrWasOverstated } from "@/lib/aqr/ui/model";
import { sortino, totalReturn, type ReturnSeries } from "@/lib/aqr/ui/stats";
import { num, pct } from "@/lib/aqr/ui/format";
import { Kpi } from "./ui";

export function MetricGrid({ metrics: m, series }: { metrics: Metrics; series: ReturnSeries | null }) {
  const ref = m.referencia;
  const ppy = m.periodos_por_anio ?? 252;
  const dsr = dsrOf(m);
  const total = series ? totalReturn(series.strategy) : null;
  const benchTotal = series ? totalReturn(series.benchmark) : null;
  const so = series ? sortino(series.strategy, ppy) : null;
  const benchSo = series ? sortino(series.benchmark, ppy) : null;
  const bh = (v: string) => (v === "—" ? "No benchmark recorded" : `Buy & hold: ${v}`);
  const versus = (mine: number | undefined | null, other: number | undefined | null, better: string, worse: string) =>
    typeof mine === "number" && typeof other === "number" ? (mine > other ? better : worse) : undefined;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <Kpi
        term="cagr"
        value={pct(m.cagr)}
        tone={typeof m.cagr === "number" && m.cagr < 0 ? "down" : undefined}
        context={bh(pct(ref?.cagr))}
        reading={versus(m.cagr, ref?.cagr, "Grew faster than holding the same assets.", "Grew slower than simply holding the assets.")}
      />
      <Kpi
        term="totalReturn"
        value={pct(total)}
        context={bh(pct(benchTotal))}
        reading={series ? versus(total, benchTotal, "Ended ahead of the benchmark.", "Ended behind the benchmark.") : "Needs the daily series, not recorded for this run."}
      />
      <Kpi
        term="sharpe"
        value={num(m.sharpe_sin_ajustar)}
        context={bh(num(ref?.sharpe))}
        reading={versus(m.sharpe_sin_ajustar, ref?.sharpe, "Better return per unit of risk than holding.", "Less return per unit of risk than holding.")}
      />
      <Kpi
        term="sortino"
        value={num(so)}
        context={bh(num(benchSo))}
        reading={series ? versus(so, benchSo, "Better than holding once only falls count.", "Worse than holding once only falls count.") : "Needs the daily series, not recorded for this run."}
      />
      <Kpi
        term="maxDrawdown"
        value={pct(m.max_drawdown)}
        context={bh(pct(ref?.max_drawdown))}
        reading={versus(m.max_drawdown, ref?.max_drawdown, "Fell less at its worst than the benchmark.", "Fell more at its worst than the benchmark.")}
      />
      <Kpi
        term="vol"
        value={pct(m.vol_anualizada)}
        context={bh(pct(ref?.vol_anualizada))}
        reading={versus(ref?.vol_anualizada, m.vol_anualizada, "Calmer than the benchmark.", "Swings more than the benchmark.")}
      />
      <Kpi
        term="dsr"
        value={dsrText(m)}
        context={
          dsrWasOverstated(m) ? `Recorded as ${m.dsr!.toFixed(2)} with the old, overstated method`
          : typeof m.n_pruebas_usado_dsr === "number" ? `Discounted for ${m.n_pruebas_usado_dsr} trials`
          : "Discovery asks for 0.80"
        }
        tone={dsr === null ? undefined : dsr >= 0.95 ? "up" : dsr >= 0.8 ? undefined : "warn"}
        reading={
          dsr === null ? undefined
          : dsr >= 0.95 ? "Clears even the strictest threshold (0.95)."
          : dsr >= 0.8 ? "Clears discovery (0.80), not the strictest level."
          : "Could easily be luck after so many trials."
        }
      />
      <Kpi
        term="profitFactor"
        value={m.profit_factor === null && (m.n_trades ?? 0) > 0 ? "No losses" : num(m.profit_factor)}
        reading={typeof m.profit_factor === "number" ? (m.profit_factor > 1 ? "Gains outweigh losses." : "Losses outweigh gains.") : undefined}
      />
      <Kpi
        term="trades"
        value={typeof m.n_trades === "number" ? m.n_trades.toLocaleString("en-US") : "—"}
        reading={typeof m.n_trades === "number" && m.n_trades < 30 ? "Few trades: read the other figures with care." : undefined}
      />
      <Kpi term="winRate" value={<span className="text-base text-text-muted">Not recorded</span>} context="Per trade" />
    </div>
  );
}
