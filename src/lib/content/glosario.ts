export type GlossaryTerm = {
  term: string;
  definition: string;
};

export const GLOSSARY: GlossaryTerm[] = [
  { term: "Backtesting", definition: "Testing an investment strategy on historical data to see how it would have behaved, before using real money." },
  { term: "Correlation", definition: "How closely two assets move together. High correlation means they rise and fall at the same time; low or negative correlation helps to diversify." },
  { term: "Diversification", definition: "Spreading money across different assets so that one bad performer does less damage." },
  { term: "Dividend", definition: "A share of a company's profits paid out periodically to its shareholders." },
  { term: "Drawdown", definition: "The percentage fall from an asset's highest point to its later lowest point. It measures how much could have been lost at the worst moment." },
  { term: "ETF", definition: "An exchange-traded fund: many assets (stocks, bonds and so on) in a single instrument that trades like a stock." },
  { term: "Fixed income", definition: "Debt instruments such as bonds that pay interest agreed in advance, usually with less risk than stocks." },
  { term: "Market capitalization", definition: "The total market value of a company: share price multiplied by the number of shares outstanding." },
  { term: "Monte Carlo simulation", definition: "Running thousands of random scenarios that respect an asset's historical behavior, to estimate a range of future outcomes." },
  { term: "Moving average", definition: "The average price of an asset over a fixed number of periods, used to smooth noise and see trends." },
  { term: "RSI (Relative Strength Index)", definition: "An indicator from 0 to 100 that flags whether an asset looks overbought (high values) or oversold (low values) in the short term." },
  { term: "Sharpe ratio", definition: "Return adjusted for the risk taken to get it. A higher Sharpe means more return per unit of risk." },
  { term: "Stock", definition: "A share of ownership in a company. Owning it means taking part in its gains and losses." },
  { term: "Value at Risk (VaR)", definition: "An estimate of the loss a portfolio should not exceed over a period at a given confidence level. A 95% one-day VaR of 3% means losses should be smaller than 3% on 95 days out of 100." },
  { term: "Volatility", definition: "How much an asset's price varies over time. More volatility means bigger moves, up or down." },
];
