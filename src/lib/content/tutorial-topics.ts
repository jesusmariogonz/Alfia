/**
 * The Learn curriculum, in publishing order: one lesson per weekday, five to a
 * module. /api/cron/tutorials hands out the first topic not yet published.
 */
export const TRACKS = ["Foundations", "Risk", "Portfolio", "Reading charts", "Testing ideas", "Companies", "Markets and macro"] as const;
export type Track = (typeof TRACKS)[number];
export type Topic = { slug: string; topic: string; track: Track };

const track = (name: Track, topics: [string, string][]): Topic[] => topics.map(([slug, topic]) => ({ slug, topic, track: name }));

export const TUTORIAL_TOPICS: Topic[] = [
  // The first lessons, already published (their slugs stay as they were).
  ...track("Foundations", [
    ["acciones-vs-etfs", "Stocks vs ETFs"],
    ["interes-compuesto", "Compound interest"],
    ["que-es-un-dividendo", "What a dividend is and what it does to the price"],
    ["que-es-la-capitalizacion-de-mercado", "Market capitalization"],
    ["bonos-basico", "How a bond works and why rates move its price"],
    ["que-es-la-inflacion-y-tus-inversiones", "Inflation and real returns"],
  ]),
  ...track("Risk", [
    ["que-es-la-volatilidad", "Volatility"],
    ["que-es-el-drawdown", "Maximum drawdown"],
    ["que-es-el-sharpe-ratio", "The Sharpe ratio"],
    ["que-es-un-stop-loss", "Stop-loss orders and their limits"],
    ["que-es-el-value-at-risk", "Value at Risk"],
    ["riesgo-sistemico-vs-especifico", "Systematic vs specific risk"],
  ]),
  ...track("Portfolio", [
    ["diversificacion-basica", "Diversification"],
    ["correlacion-entre-activos", "Correlation between assets"],
    ["dca-costo-promedio", "Dollar-cost averaging"],
    ["rebalanceo-de-portafolio", "Rebalancing"],
  ]),
  ...track("Testing ideas", [
    ["backtesting-para-principiantes", "Backtesting"],
    ["leer-una-simulacion-de-montecarlo", "Reading a Monte Carlo simulation"],
  ]),
  // New lessons.
  ...track("Reading charts", [
    ["reading-candlesticks", "Reading a candlestick: open, high, low, close"],
    ["support-and-resistance", "Support and resistance levels"],
    ["trends-and-moving-averages", "Trends and moving averages"],
    ["what-volume-tells-you", "What volume tells you, and what it does not"],
    ["vwap", "VWAP and why intraday traders watch it"],
  ]),
  ...track("Testing ideas", [
    ["beating-random-entries", "Why a strategy has to beat random entries"],
    ["sample-size", "Sample size: why 10 winning trades prove little"],
    ["look-ahead-bias", "Look-ahead bias"],
    ["overfitting", "Overfitting"],
    ["multiple-testing", "Multiple testing: try enough ideas and one looks great"],
  ]),
  ...track("Risk", [
    ["position-sizing", "Position sizing: how much to risk per trade"],
    ["risk-reward-and-win-rate", "Risk/reward, win rate and expectancy"],
    ["losses-and-recovery", "The math of losses: a 50% fall needs a 100% gain"],
    ["leverage", "Leverage"],
    ["sesgos-comunes-al-invertir", "Common behavioral biases in investing"],
  ]),
  ...track("Markets and macro", [
    ["bid-ask-spread", "Bid, ask and the spread"],
    ["order-types", "Market, limit and stop orders"],
    ["liquidity", "Liquidity"],
    ["what-an-index-is", "What a stock index is and how it is weighted"],
    ["short-selling", "Short selling"],
  ]),
  ...track("Companies", [
    ["income-statement", "Reading an income statement"],
    ["balance-sheet", "Reading a balance sheet"],
    ["free-cash-flow", "Free cash flow"],
    ["pe-ratio", "The P/E ratio and its traps"],
    ["earnings-season", "Earnings season and why a good report can sink a stock"],
  ]),
  ...track("Markets and macro", [
    ["central-banks-and-rates", "Central banks and interest rates"],
    ["cpi", "The consumer price index (CPI)"],
    ["jobs-report", "The US jobs report"],
    ["yield-curve", "The yield curve"],
    ["recessions", "What a recession is and how markets behave around one"],
  ]),
  ...track("Testing ideas", [
    ["costs-and-slippage", "Costs and slippage"],
    ["in-sample-out-of-sample", "In-sample vs out-of-sample"],
    ["walk-forward", "Walk-forward testing"],
    ["survivorship-bias", "Survivorship bias"],
    ["benchmarks", "Choosing a fair benchmark"],
  ]),
  ...track("Portfolio", [
    ["asset-allocation", "Asset allocation"],
    ["index-funds-vs-stock-picking", "Index funds vs picking stocks"],
    ["fees-over-time", "What a 1% fee costs over 30 years"],
    ["emergency-fund", "The emergency fund comes before investing"],
    ["time-horizon", "Time horizon"],
  ]),
];
