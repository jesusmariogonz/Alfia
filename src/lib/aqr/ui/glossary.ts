/* Plain-language definitions of every term the interface shows. */

export type Term = { label: string; help: string };

export const GLOSSARY = {
  cagr: { label: "CAGR", help: "Compound annual growth rate: the steady yearly return that would give the same final result." },
  sharpe: { label: "Sharpe ratio", help: "Return per unit of volatility, annualized. Above 1 is usually considered strong. It does not account for how many ideas were tried." },
  sortino: { label: "Sortino ratio", help: "Like Sharpe, but only counts downside volatility." },
  maxDrawdown: { label: "Max drawdown", help: "Largest fall from a peak to a later low. A measure of the worst pain along the way." },
  vol: { label: "Volatility", help: "How much returns swing, annualized. Higher means riskier." },
  winRate: { label: "Win rate", help: "Share of trades that made money. The backtest engine does not record it per trade, so none is shown." },
  positivePeriods: { label: "Positive periods", help: "Share of days with a position that ended up. Not the same as a per-trade win rate." },
  profitFactor: { label: "Profit factor", help: "Gross gains divided by gross losses across trades. Above 1 means gains exceed losses." },
  dsr: { label: "Deflated Sharpe", help: "Probability that the Sharpe is real after discounting how many hypotheses the lab has tried and the shape of the returns. Closer to 1 is better. ≈ marks a value recalculated for older runs, whose recorded figure was overstated." },
  placebo: { label: "Placebo p-value", help: "The same positions are shifted to random dates many times. This is the share of shifts that did at least as well. Lower is better." },
  trades: { label: "Trades", help: "Number of position changes counted as trades in the backtest." },
  totalReturn: { label: "Total return", help: "Compounded return over the whole tested period, after modelled costs." },
  excessSharpe: { label: "Excess Sharpe", help: "Strategy Sharpe minus the Sharpe of simply buying and holding the same assets." },
  benchmark: { label: "Benchmark", help: "Buy and hold: equal amounts in the same assets on day one, never touched again." },
  walkforward: { label: "Walk-forward", help: "The history is split into consecutive blocks to see whether the result holds in each one." },
  beta: { label: "Beta", help: "How much the strategy moves when the benchmark moves. 0 means unrelated, 1 means in step." },
  alpha: { label: "Alpha", help: "Annualized return not explained by exposure to the benchmark." },
} satisfies Record<string, Term>;

export type TermKey = keyof typeof GLOSSARY;

export const PROFILE_HELP: Record<string, string> = {
  DISCOVERY: "First, permissive filter. Passing it means the idea deserves more testing, not that the edge is confirmed.",
  VALIDATION: "Stricter filter applied after discovery.",
  DEPLOYMENT: "Strictest filter: also needs independent out-of-sample reproductions.",
};
