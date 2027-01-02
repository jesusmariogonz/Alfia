import type { Scan, ScanNote } from "@/lib/scan/scan";
import type { PatternId } from "@/lib/scan/patterns";

export const PATTERNS: Record<PatternId, string> = {
  sweep: "Swing sweep",
  squeeze: "Squeeze breakout",
  volume: "Volume surge",
  fib: "Fibonacci pullback",
  level: "Level break",
};

export const price = (x: number) => {
  const digits = x >= 10000 ? 0 : 2;
  return x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
};
export const signedR = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(2)}R`;

export function clock(t: number, timezone: string, withDay = false) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
    ...(withDay ? { month: "short", day: "numeric" } : {}),
  }).format(new Date(t * 1000));
}

/** What the candles did, and nothing about why: no cause here has been tested. */
export function explain(n: ScanNote): string {
  const up = n.dir === 1;
  switch (n.pattern) {
    case "sweep":
      return `Price went ${up ? "under the last swing low" : "over the last swing high"} at ${price(n.level)} and closed back ${up ? "above" : "below"} it.`;
    case "squeeze":
      return `Bollinger Bands had stayed inside the Keltner Channel for ${n.detail} candles (a narrow range), then price closed ${up ? "above the upper" : "below the lower"} band.`;
    case "volume":
      return `This ${up ? "green" : "red"} candle traded ${n.detail.toFixed(1)}× the usual volume for this time of day.`;
    case "fib":
      return `The last ${up ? "rise" : "fall"} gave back ${Math.round(n.detail * 100)}%, then a candle closed ${up ? "above the previous high" : "below the previous low"}.`;
    case "level":
      return `Price closed ${up ? "above" : "below"} ${price(n.level)}, a level where price had turned ${n.detail} times.`;
  }
}

export function outcome(n: ScanNote): { text: string; tone: "up" | "down" | "muted" } {
  const t = n.trade;
  if (!t) return { text: "No next candle in the session to act on.", tone: "muted" };
  if (t.r === null) return { text: "Still open: neither the stop nor the target has been reached.", tone: "muted" };
  const how = t.result === "target" ? "Reached the 2R target" : t.result === "stop" ? "Hit the stop" : "Closed on time";
  return { text: `${how}: ${signedR(t.r)} after costs.`, tone: t.r > 0 ? "up" : "down" };
}

export function history(scan: Scan, n: ScanNote): string {
  const s = scan.stats.find((x) => x.pattern === n.pattern && x.dir === n.dir);
  if (!s || !s.n || s.avgR === null) return "No earlier cases to compare.";
  const base = `${s.n} cases in ${scan.history.sessions} sessions: average ${signedR(s.avgR)}`;
  const random = s.randomR === null ? "" : ` vs ${signedR(s.randomR)} entering at random`;
  const verdict = { few: "Too few to judge.", better: "Better than random.", worse: "Worse than random.", same: "No better than random." }[s.verdict];
  return `${base}${random}. ${verdict}`;
}
