export type AssetClass = "accion" | "cripto" | "etf";

export type UniverseAsset = {
  symbol: string;
  name: string;
  sector: string;
  assetClass: AssetClass;
  /** Referencias anuales del activo. Los precios salen de datos reales (index.ts). */
  basePrice: number;
  annualDrift: number;
  annualVolatility: number;
  /** How headlines name it, when the first word of `name` is not distinctive. */
  newsTerm?: string;
};

/**
 * Universo de activos soportados. El historial diario sale de Yahoo Finance y el precio
 * actual de acciones y ETFs, de Finnhub (ver `index.ts`). Ampliar la cobertura más allá de esta lista
 * fija implicaría reemplazar esto por una llamada al endpoint de referencia
 * de tickers de Finnhub — el resto del código solo depende de `UniverseAsset`.
 */
export const UNIVERSE: UniverseAsset[] = [
  { symbol: "AAPL", name: "Apple Inc.", sector: "Tecnología", assetClass: "accion", basePrice: 227.14, annualDrift: 0.14, annualVolatility: 0.28 },
  { symbol: "MSFT", name: "Microsoft Corp.", sector: "Tecnología", assetClass: "accion", basePrice: 418.32, annualDrift: 0.15, annualVolatility: 0.25 },
  { symbol: "NVDA", name: "NVIDIA Corp.", sector: "Tecnología", assetClass: "accion", basePrice: 121.07, annualDrift: 0.30, annualVolatility: 0.55 },
  { symbol: "AMZN", name: "Amazon.com Inc.", sector: "Consumo discrecional", assetClass: "accion", basePrice: 186.51, annualDrift: 0.16, annualVolatility: 0.32 },
  { symbol: "GOOGL", name: "Alphabet Inc.", sector: "Comunicaciones", assetClass: "accion", basePrice: 168.23, annualDrift: 0.13, annualVolatility: 0.27 },
  { symbol: "TSLA", name: "Tesla Inc.", sector: "Consumo discrecional", assetClass: "accion", basePrice: 246.90, annualDrift: 0.10, annualVolatility: 0.62 },
  { symbol: "JPM", name: "JPMorgan Chase & Co.", sector: "Financiero", assetClass: "accion", basePrice: 214.77, annualDrift: 0.11, annualVolatility: 0.24 },
  { symbol: "XOM", name: "Exxon Mobil Corp.", sector: "Energía", assetClass: "accion", basePrice: 118.45, annualDrift: 0.07, annualVolatility: 0.26 },
  { symbol: "JNJ", name: "Johnson & Johnson", sector: "Salud", assetClass: "accion", basePrice: 152.30, annualDrift: 0.06, annualVolatility: 0.16, newsTerm: "Johnson & Johnson" },
  { symbol: "KO", name: "The Coca-Cola Co.", sector: "Consumo básico", assetClass: "accion", basePrice: 63.18, annualDrift: 0.06, annualVolatility: 0.14, newsTerm: "Coca-Cola" },
  { symbol: "PG", name: "Procter & Gamble", sector: "Consumo básico", assetClass: "accion", basePrice: 171.02, annualDrift: 0.07, annualVolatility: 0.15 },
  { symbol: "META", name: "Meta Platforms Inc.", sector: "Comunicaciones", assetClass: "accion", basePrice: 703.13, annualDrift: 0.12, annualVolatility: 0.41, newsTerm: "Meta Platforms" },
  { symbol: "AVGO", name: "Broadcom Inc.", sector: "Tecnología", assetClass: "accion", basePrice: 386.85, annualDrift: 0.14, annualVolatility: 0.52 },
  { symbol: "AMD", name: "Advanced Micro Devices", sector: "Tecnología", assetClass: "accion", basePrice: 466.37, annualDrift: 0.15, annualVolatility: 0.60, newsTerm: "AMD" },
  { symbol: "ORCL", name: "Oracle Corp.", sector: "Tecnología", assetClass: "accion", basePrice: 111.04, annualDrift: 0.10, annualVolatility: 0.50 },
  { symbol: "NFLX", name: "Netflix Inc.", sector: "Comunicaciones", assetClass: "accion", basePrice: 62.34, annualDrift: 0.12, annualVolatility: 0.35 },
  { symbol: "CRM", name: "Salesforce Inc.", sector: "Tecnología", assetClass: "accion", basePrice: 152.53, annualDrift: 0.10, annualVolatility: 0.40 },
  { symbol: "ADBE", name: "Adobe Inc.", sector: "Tecnología", assetClass: "accion", basePrice: 202.2, annualDrift: 0.09, annualVolatility: 0.37 },
  { symbol: "INTC", name: "Intel Corp.", sector: "Tecnología", assetClass: "accion", basePrice: 55.52, annualDrift: 0.07, annualVolatility: 0.65 },
  { symbol: "CSCO", name: "Cisco Systems", sector: "Tecnología", assetClass: "accion", basePrice: 134.31, annualDrift: 0.09, annualVolatility: 0.30 },
  { symbol: "QCOM", name: "Qualcomm Inc.", sector: "Tecnología", assetClass: "accion", basePrice: 158.28, annualDrift: 0.10, annualVolatility: 0.45 },
  { symbol: "PLTR", name: "Palantir Technologies", sector: "Tecnología", assetClass: "accion", basePrice: 210.54, annualDrift: 0.15, annualVolatility: 0.63 },
  { symbol: "UBER", name: "Uber Technologies", sector: "Industrial", assetClass: "accion", basePrice: 58.37, annualDrift: 0.10, annualVolatility: 0.36 },
  { symbol: "BRK-B", name: "Berkshire Hathaway", sector: "Financiero", assetClass: "accion", basePrice: 587.01, annualDrift: 0.10, annualVolatility: 0.17 },
  { symbol: "V", name: "Visa Inc.", sector: "Financiero", assetClass: "accion", basePrice: 434.24, annualDrift: 0.11, annualVolatility: 0.22 },
  { symbol: "MA", name: "Mastercard Inc.", sector: "Financiero", assetClass: "accion", basePrice: 663.6, annualDrift: 0.12, annualVolatility: 0.23 },
  { symbol: "BAC", name: "Bank of America", sector: "Financiero", assetClass: "accion", basePrice: 46.49, annualDrift: 0.09, annualVolatility: 0.26, newsTerm: "Bank of America" },
  { symbol: "GS", name: "Goldman Sachs", sector: "Financiero", assetClass: "accion", basePrice: 797.02, annualDrift: 0.10, annualVolatility: 0.32, newsTerm: "Goldman" },
  { symbol: "LLY", name: "Eli Lilly and Co.", sector: "Salud", assetClass: "accion", basePrice: 1326.73, annualDrift: 0.14, annualVolatility: 0.38, newsTerm: "Eli Lilly" },
  { symbol: "UNH", name: "UnitedHealth Group", sector: "Salud", assetClass: "accion", basePrice: 350.1, annualDrift: 0.09, annualVolatility: 0.40 },
  { symbol: "ABBV", name: "AbbVie Inc.", sector: "Salud", assetClass: "accion", basePrice: 290.78, annualDrift: 0.09, annualVolatility: 0.25 },
  { symbol: "MRK", name: "Merck & Co.", sector: "Salud", assetClass: "accion", basePrice: 137.39, annualDrift: 0.07, annualVolatility: 0.27 },
  { symbol: "PFE", name: "Pfizer Inc.", sector: "Salud", assetClass: "accion", basePrice: 26.41, annualDrift: 0.04, annualVolatility: 0.24 },
  { symbol: "WMT", name: "Walmart Inc.", sector: "Consumo básico", assetClass: "accion", basePrice: 123.21, annualDrift: 0.09, annualVolatility: 0.23 },
  { symbol: "COST", name: "Costco Wholesale", sector: "Consumo básico", assetClass: "accion", basePrice: 1051.37, annualDrift: 0.10, annualVolatility: 0.21 },
  { symbol: "PEP", name: "PepsiCo Inc.", sector: "Consumo básico", assetClass: "accion", basePrice: 139.26, annualDrift: 0.06, annualVolatility: 0.20 },
  { symbol: "HD", name: "The Home Depot", sector: "Consumo discrecional", assetClass: "accion", basePrice: 319.86, annualDrift: 0.09, annualVolatility: 0.25, newsTerm: "Home Depot" },
  { symbol: "MCD", name: "McDonald's Corp.", sector: "Consumo discrecional", assetClass: "accion", basePrice: 288.55, annualDrift: 0.08, annualVolatility: 0.19 },
  { symbol: "NKE", name: "Nike Inc.", sector: "Consumo discrecional", assetClass: "accion", basePrice: 32.44, annualDrift: 0.07, annualVolatility: 0.40 },
  { symbol: "DIS", name: "The Walt Disney Co.", sector: "Comunicaciones", assetClass: "accion", basePrice: 133.12, annualDrift: 0.08, annualVolatility: 0.28, newsTerm: "Disney" },
  { symbol: "CVX", name: "Chevron Corp.", sector: "Energía", assetClass: "accion", basePrice: 215.87, annualDrift: 0.07, annualVolatility: 0.25 },
  { symbol: "BA", name: "The Boeing Co.", sector: "Industrial", assetClass: "accion", basePrice: 158.98, annualDrift: 0.08, annualVolatility: 0.36, newsTerm: "Boeing" },
  { symbol: "CAT", name: "Caterpillar Inc.", sector: "Industrial", assetClass: "accion", basePrice: 567.74, annualDrift: 0.10, annualVolatility: 0.32 },
  { symbol: "AMX", name: "America Movil", sector: "Comunicaciones", assetClass: "accion", basePrice: 25.27, annualDrift: 0.08, annualVolatility: 0.26, newsTerm: "America Movil" },
  { symbol: "FMX", name: "FEMSA", sector: "Consumo básico", assetClass: "accion", basePrice: 119.33, annualDrift: 0.08, annualVolatility: 0.25, newsTerm: "FEMSA" },
  { symbol: "SPY", name: "SPDR S&P 500 ETF", sector: "Índice", assetClass: "etf", basePrice: 553.21, annualDrift: 0.10, annualVolatility: 0.17, newsTerm: "S&P 500" },
  { symbol: "QQQ", name: "Invesco QQQ Trust", sector: "Índice", assetClass: "etf", basePrice: 481.60, annualDrift: 0.13, annualVolatility: 0.22, newsTerm: "Nasdaq" },
  { symbol: "DIA", name: "SPDR Dow Jones Industrial Average ETF", sector: "Índice", assetClass: "etf", basePrice: 412.30, annualDrift: 0.08, annualVolatility: 0.15, newsTerm: "Dow" },
  { symbol: "IWM", name: "iShares Russell 2000 ETF", sector: "Índice", assetClass: "etf", basePrice: 218.40, annualDrift: 0.07, annualVolatility: 0.21, newsTerm: "Russell" },
  { symbol: "BTC", name: "Bitcoin", sector: "Cripto", assetClass: "cripto", basePrice: 61204, annualDrift: 0.20, annualVolatility: 0.65 },
  { symbol: "ETH", name: "Ethereum", sector: "Cripto", assetClass: "cripto", basePrice: 3012, annualDrift: 0.18, annualVolatility: 0.75 },
  { symbol: "GLD", name: "SPDR Gold Shares", sector: "Refugio (oro)", assetClass: "etf", basePrice: 245.80, annualDrift: 0.09, annualVolatility: 0.14, newsTerm: "gold" },
  { symbol: "USO", name: "United States Oil Fund", sector: "Energía (petróleo)", assetClass: "etf", basePrice: 74.30, annualDrift: 0.03, annualVolatility: 0.34, newsTerm: "oil" },
  { symbol: "TLT", name: "iShares 20+ Year Treasury Bond ETF", sector: "Refugio (bonos)", assetClass: "etf", basePrice: 92.50, annualDrift: 0.02, annualVolatility: 0.15, newsTerm: "Treasury" },
  { symbol: "SMH", name: "VanEck Semiconductor ETF", sector: "Tecnología", assetClass: "etf", basePrice: 431.04, annualDrift: 0.12, annualVolatility: 0.40, newsTerm: "semiconductor" },
  { symbol: "XLK", name: "Technology Select Sector SPDR", sector: "Tecnología", assetClass: "etf", basePrice: 162.99, annualDrift: 0.12, annualVolatility: 0.27, newsTerm: "tech stocks" },
  { symbol: "XLF", name: "Financial Select Sector SPDR", sector: "Financiero", assetClass: "etf", basePrice: 54.9, annualDrift: 0.08, annualVolatility: 0.19, newsTerm: "bank stocks" },
  { symbol: "XLE", name: "Energy Select Sector SPDR", sector: "Energía", assetClass: "etf", basePrice: 62.74, annualDrift: 0.07, annualVolatility: 0.26, newsTerm: "energy stocks" },
  { symbol: "XLV", name: "Health Care Select Sector SPDR", sector: "Salud", assetClass: "etf", basePrice: 179.66, annualDrift: 0.08, annualVolatility: 0.16, newsTerm: "health care stocks" },
  { symbol: "SLV", name: "iShares Silver Trust", sector: "Metales", assetClass: "etf", basePrice: 38.03, annualDrift: 0.06, annualVolatility: 0.35, newsTerm: "silver" },
  { symbol: "EEM", name: "iShares MSCI Emerging Markets ETF", sector: "Internacional", assetClass: "etf", basePrice: 56.42, annualDrift: 0.07, annualVolatility: 0.21, newsTerm: "emerging markets" },
  { symbol: "EFA", name: "iShares MSCI EAFE ETF", sector: "Internacional", assetClass: "etf", basePrice: 99.09, annualDrift: 0.07, annualVolatility: 0.17, newsTerm: "international stocks" },
  { symbol: "EWW", name: "iShares MSCI Mexico ETF", sector: "Internacional", assetClass: "etf", basePrice: 70.41, annualDrift: 0.08, annualVolatility: 0.25, newsTerm: "Mexico" },
  { symbol: "HYG", name: "iShares High Yield Corporate Bond ETF", sector: "Crédito", assetClass: "etf", basePrice: 75.58, annualDrift: 0.05, annualVolatility: 0.07, newsTerm: "high yield" },
  { symbol: "VNQ", name: "Vanguard Real Estate ETF", sector: "Inmobiliario", assetClass: "etf", basePrice: 94.81, annualDrift: 0.06, annualVolatility: 0.19, newsTerm: "real estate" },
  { symbol: "SOL", name: "Solana", sector: "Cripto", assetClass: "cripto", basePrice: 57.64, annualDrift: 0.15, annualVolatility: 0.80 },
  { symbol: "XRP", name: "XRP", sector: "Cripto", assetClass: "cripto", basePrice: 0.7208, annualDrift: 0.12, annualVolatility: 0.80 },
  { symbol: "BNB", name: "BNB", sector: "Cripto", assetClass: "cripto", basePrice: 446.6, annualDrift: 0.12, annualVolatility: 0.60 },
  { symbol: "ADA", name: "Cardano", sector: "Cripto", assetClass: "cripto", basePrice: 0.1202, annualDrift: 0.10, annualVolatility: 0.85 },
  { symbol: "DOGE", name: "Dogecoin", sector: "Cripto", assetClass: "cripto", basePrice: 0.0438, annualDrift: 0.08, annualVolatility: 0.90 },
];

export function findAsset(symbol: string): UniverseAsset | undefined {
  return UNIVERSE.find((a) => a.symbol === symbol.toUpperCase());
}

const newsName = (a: UniverseAsset) => a.newsTerm ?? a.name.split(" ")[0];

/** A broad database pattern; confirm each hit with `mentionsAsset`. */
export const newsPattern = (a: UniverseAsset) => `%${newsName(a)}%`;

/** Whole words only: "V" or "Intel" must not match inside another word. */
export function mentionsAsset(text: string, a: UniverseAsset): boolean {
  const word = (term: string, flags: string) => new RegExp(`(^|\\W)${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|\\W)`, flags).test(text);
  return word(newsName(a), "i") || (a.symbol.length >= 3 && word(a.symbol, ""));
}
