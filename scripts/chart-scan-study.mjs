// Runs the protocol in docs/chart-scan-study.md.
//   node --experimental-strip-types scripts/chart-scan-study.mjs [--count]
// --count only downloads and counts candles, without computing any result.
import { UNIVERSE } from "../src/lib/market-data/universe.ts";
import { atr, detect, simulate } from "../src/lib/scan/patterns.ts";

const COST = { etf: 0.0001, accion: 0.0003, cripto: 0.0015 };
const CLOSE = 16 * 3600;
const DRAWS = 40;

async function load(asset) {
  const crypto = asset.assetClass === "cripto";
  const ticker = crypto ? `${asset.symbol}-USD` : asset.symbol;
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?range=730d&interval=1h`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; research-client/1.0)" },
  });
  if (!res.ok) throw new Error(`${asset.symbol}: ${res.status}`);
  const chart = (await res.json()).chart.result[0];
  const q = chart.indicators.quote[0];
  const wall = new Intl.DateTimeFormat("sv-SE", { timeZone: crypto ? "UTC" : chart.meta.exchangeTimezoneName, dateStyle: "short", timeStyle: "medium" });
  const now = Date.now() / 1000;
  const bars = [];
  chart.timestamp.forEach((t, i) => {
    const [o, h, l, c] = [q.open[i], q.high[i], q.low[i], q.close[i]];
    if (o == null || h == null || l == null || c == null) return;
    const [session, time] = wall.format(new Date(t * 1000)).split(" ");
    const [hh, mm] = time.split(":").map(Number);
    const slot = hh * 3600 + mm * 60;
    // Only whole candles on the grid: hh:00 for crypto, hh:30 for the US session (its last one ends at the close).
    if (mm !== (crypto ? 0 : 30) || (!crypto && slot >= CLOSE)) return;
    if (t + (crypto ? 3600 : Math.min(3600, CLOSE - slot)) > now) return;
    bars.push({ t, o, h, l, c, v: q.volume[i] ?? 0, session, slot });
  });
  if (!crypto) bars.forEach((b, i) => (b.last = bars[i + 1] ? bars[i + 1].session !== b.session : b.slot + 3600 >= CLOSE));
  return bars;
}

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const week = (t) => Math.floor((t / 86400 + 3) / 7);

const data = [];
for (const asset of UNIVERSE) data.push({ asset, bars: await load(asset) });
for (const { asset, bars } of data) console.error(asset.symbol, bars.length, new Date(bars[0].t * 1000).toISOString().slice(0, 10), new Date(bars.at(-1).t * 1000).toISOString().slice(0, 10));
if (process.argv.includes("--count")) process.exit(0);

const rand = random(7);
const trades = [];
for (const { asset, bars } of data) {
  const cost = COST[asset.assetClass];
  const ranges = atr(bars);
  const bySlot = new Map();
  bars.forEach((b, i) => i >= 20 && bySlot.set(b.slot, [...(bySlot.get(b.slot) ?? []), i]));
  for (const s of detect(bars)) {
    const a = ranges[s.i];
    const trade = simulate(bars, s.i, s.dir, s.stop, a, cost);
    if (!trade || trade.r === null) continue;
    const distance = Math.abs(trade.entry - trade.stop) / a;
    const pool = bySlot.get(bars[s.i].slot) ?? [];
    const base = [];
    for (let k = 0; k < DRAWS; k++) {
      const j = pool[Math.floor(rand() * pool.length)];
      if (!ranges[j] || !bars[j + 1]) continue;
      const other = simulate(bars, j, s.dir, bars[j + 1].o - s.dir * distance * ranges[j], ranges[j], cost);
      if (other && other.r !== null) base.push(other.r);
    }
    if (base.length) trades.push({ key: `${s.pattern} ${s.dir === 1 ? "up" : "down"}`, t: bars[s.i].t, r: trade.r, random: mean(base) });
  }
}

const times = trades.map((x) => x.t);
const middle = (times.reduce((a, b) => Math.min(a, b)) + times.reduce((a, b) => Math.max(a, b))) / 2;
const rows = [];
for (const pattern of ["sweep", "squeeze", "volume", "fib", "level"]) {
  for (const dir of ["up", "down"]) {
    const set = trades.filter((x) => x.key === `${pattern} ${dir}`);
    const excess = (x) => x.r - x.random;
    const m = mean(set.map(excess));
    const clusters = new Map();
    for (const x of set) clusters.set(week(x.t), (clusters.get(week(x.t)) ?? 0) + excess(x) - m);
    const G = clusters.size;
    const se = (Math.sqrt([...clusters.values()].reduce((s, v) => s + v * v, 0)) / set.length) * Math.sqrt(G / (G - 1));
    const t = m / se;
    const first = mean(set.filter((x) => x.t < middle).map(excess));
    const second = mean(set.filter((x) => x.t >= middle).map(excess));
    const avg = mean(set.map((x) => x.r));
    const verdict = set.length >= 200 && avg > 0 && t > 2.58 && first > 0 && second > 0 ? "WORKS" : t < -2.58 ? "worse than random" : "no evidence";
    rows.push({ pattern, dir, n: set.length, win: set.filter((x) => x.r > 0).length / set.length, avg, random: mean(set.map((x) => x.random)), excess: m, t, first, second, verdict });
  }
}
console.log(JSON.stringify({ trades: trades.length, split: new Date(middle * 1000).toISOString().slice(0, 10), rows }, null, 1));
