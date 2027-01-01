/* Statistics derived for display from the stored daily returns of a backtest.
   They describe the series; the verdict uses only the engine's own metrics. */

export type ReturnSeries = { dates: string[]; strategy: number[]; benchmark: number[] };

export function equity(returns: number[]): number[] {
  let value = 1;
  return returns.map((r) => (value *= 1 + r));
}

export function drawdown(curve: number[]): number[] {
  let peak = 1;
  return curve.map((v) => {
    peak = Math.max(peak, v);
    return v / peak - 1;
  });
}

export function totalReturn(returns: number[]): number | null {
  return returns.length ? returns.reduce((acc, r) => acc * (1 + r), 1) - 1 : null;
}

export function annualizedVol(returns: number[], periods = 252): number | null {
  if (returns.length < 2) return null;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance * periods);
}

export function sharpe(returns: number[], periods = 252): number | null {
  const vol = annualizedVol(returns, periods);
  if (!vol) return null;
  return ((returns.reduce((a, b) => a + b, 0) / returns.length) * periods) / vol;
}

/** Sortino with a target of zero. */
export function sortino(returns: number[], periods = 252): number | null {
  if (returns.length < 2) return null;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const downside = Math.sqrt(returns.reduce((a, b) => a + Math.min(b, 0) ** 2, 0) / returns.length);
  return downside > 0 ? (mean * periods) / (downside * Math.sqrt(periods)) : null;
}

/** Share of periods with a position that ended up. This is not a per-trade win
 *  rate, which the engine does not record. */
export function positivePeriods(returns: number[]): number | null {
  const active = returns.filter((r) => r !== 0);
  return active.length ? active.filter((r) => r > 0).length / active.length : null;
}

export function rollingVol(returns: number[], window: number, periods = 252): (number | null)[] {
  return returns.map((_, i) => (i + 1 < window ? null : annualizedVol(returns.slice(i + 1 - window, i + 1), periods)));
}

/** Compounded return per calendar month ("YYYY-MM"). */
export function monthlyReturns(dates: string[], returns: number[]): { month: string; value: number }[] {
  const out: { month: string; value: number }[] = [];
  for (let i = 0; i < dates.length; i++) {
    const month = dates[i].slice(0, 7);
    const last = out[out.length - 1];
    if (last?.month === month) last.value = (1 + last.value) * (1 + returns[i]) - 1;
    else out.push({ month, value: returns[i] });
  }
  return out;
}

export function yearlyReturns(dates: string[], returns: number[]): { year: string; value: number }[] {
  const out: { year: string; value: number }[] = [];
  for (const m of monthlyReturns(dates, returns)) {
    const year = m.month.slice(0, 4);
    const last = out[out.length - 1];
    if (last?.year === year) last.value = (1 + last.value) * (1 + m.value) - 1;
    else out.push({ year, value: m.value });
  }
  return out;
}

export function histogram(values: number[], bins = 31): { from: number; to: number; count: number }[] {
  if (values.length < 2) return [];
  // Symmetric around zero and clipped at the 99.5th percentile, so a few
  // outliers do not flatten the shape. Clipped values land in the end bins.
  const sorted = values.map(Math.abs).sort((a, b) => a - b);
  const limit = sorted[Math.floor(sorted.length * 0.995)] || sorted[sorted.length - 1] || 0.01;
  const width = (2 * limit) / bins;
  const out = Array.from({ length: bins }, (_, i) => ({ from: -limit + i * width, to: -limit + (i + 1) * width, count: 0 }));
  for (const v of values) out[Math.max(0, Math.min(bins - 1, Math.floor((v + limit) / width)))].count += 1;
  return out;
}
