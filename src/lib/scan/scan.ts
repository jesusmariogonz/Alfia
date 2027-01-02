import { findAsset } from "@/lib/market-data/universe";
import { atr, detect, levelAt, pivots, simulate, statistics, vwap, type Bar, type Signal, type Stat, type Trade } from "./patterns";

export const TIMEFRAMES = { "5m": { seconds: 300, shownSessions: 2 }, "15m": { seconds: 900, shownSessions: 5 } } as const;
export type Timeframe = keyof typeof TIMEFRAMES;

/** Assumed cost of a round trip (spread, slippage and fees), as a fraction of price. */
const COST = { etf: 0.0001, accion: 0.0003, cripto: 0.0015 };

/** US regular session ends at 16:00 exchange time. */
const CLOSE = 16 * 3600;

export type ScanNote = Signal & { trade: Trade | null };
export type Scan = {
  symbol: string;
  name: string;
  timeframe: Timeframe;
  timezone: string;
  candles: { t: number; o: number; h: number; l: number; c: number; v: number; vwap: number }[];
  notes: ScanNote[];
  levels: { price: number; touches: number; side: "resistance" | "support" }[];
  stats: Stat[];
  cost: number;
  history: { from: number; to: number; sessions: number };
};

type Chart = {
  meta: { exchangeTimezoneName: string };
  timestamp?: number[];
  indicators: { quote: { open: (number | null)[]; high: (number | null)[]; low: (number | null)[]; close: (number | null)[]; volume: (number | null)[] }[] };
};

/** 60 days of intraday candles from Yahoo Finance (unofficial, free). Only
 *  closed candles, so a signal never disappears while one is still forming. */
export async function runScan(symbol: string, timeframe: Timeframe): Promise<Scan | null> {
  const asset = findAsset(symbol);
  if (!asset) return null;
  const crypto = asset.assetClass === "cripto";
  const ticker = crypto ? `${asset.symbol}-USD` : asset.symbol;
  const res = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=60d&interval=${timeframe}`,
    { headers: { "User-Agent": "Mozilla/5.0 (compatible; research-client/1.0)" }, cache: "no-store" },
  );
  if (!res.ok) return null;
  const chart: Chart | undefined = (await res.json())?.chart?.result?.[0];
  const quote = chart?.indicators?.quote?.[0];
  if (!chart?.timestamp || !quote) return null;

  const { seconds, shownSessions } = TIMEFRAMES[timeframe];
  const timezone = crypto ? "UTC" : chart.meta.exchangeTimezoneName;
  // Wall-clock time in the exchange's zone, so daylight saving changes inside the 60 days are honoured.
  const wall = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone, dateStyle: "short", timeStyle: "medium" });
  const now = Date.now() / 1000;
  const bars: Bar[] = [];
  chart.timestamp.forEach((t, i) => {
    const [o, h, l, c] = [quote.open[i], quote.high[i], quote.low[i], quote.close[i]];
    if (o == null || h == null || l == null || c == null || t % seconds !== 0 || t + seconds > now) return;
    const [session, time] = wall.format(new Date(t * 1000)).split(" ");
    const [hh, mm] = time.split(":").map(Number);
    const slot = hh * 3600 + mm * 60;
    if (!crypto && slot >= CLOSE) return; // Yahoo adds the closing print as one more candle
    bars.push({ t, o, h, l, c, v: quote.volume[i] ?? 0, session, slot });
  });
  if (!crypto) {
    bars.forEach((b, i) => {
      b.last = bars[i + 1] ? bars[i + 1].session !== b.session : b.slot + seconds >= CLOSE;
    });
  }
  if (bars.length < 100) return null;

  const cost = COST[asset.assetClass];
  const signals = detect(bars);
  const ranges = atr(bars);
  const average = vwap(bars);
  const sessions = [...new Set(bars.map((b) => b.session))];
  const firstShown = bars.findIndex((b) => b.session === sessions.at(-shownSessions));
  const from = Math.max(firstShown, 0);

  const { highs, lows } = pivots(bars);
  const end = bars.length;
  const band = 0.3 * (ranges[end - 1] ?? 0);
  const levels: Scan["levels"] = [];
  const resistance = levelAt(bars, highs, end, band, 1);
  const support = levelAt(bars, lows, end, band, -1);
  if (resistance) levels.push({ ...resistance, side: "resistance" });
  if (support) levels.push({ ...support, side: "support" });

  const round = (x: number) => Math.round(x * 10000) / 10000;
  return {
    symbol: asset.symbol,
    name: asset.name,
    timeframe,
    timezone,
    candles: bars.slice(from).map((b, k) => ({ t: b.t, o: round(b.o), h: round(b.h), l: round(b.l), c: round(b.c), v: b.v, vwap: round(average[from + k]) })),
    notes: signals
      .filter((s) => s.i >= from)
      .map((s) => {
        const trade = simulate(bars, s.i, s.dir, s.stop, ranges[s.i] as number, cost);
        return { ...s, i: s.i - from, trade: trade && { ...trade, exitIndex: trade.exitIndex - from } };
      }),
    levels,
    stats: statistics(bars, signals, cost),
    cost,
    history: { from: bars[0].t, to: bars[end - 1].t, sessions: sessions.length },
  };
}
