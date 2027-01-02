/* Intraday pattern detection and an honest record of how each pattern did.
   Pure functions, no imports. A signal at candle i uses only candles up to i
   (a swing counts once the candles that confirm it have closed), the entry is
   the next candle's open, and each pattern is compared with random entries at
   the same time of day with the same direction and stop distance. */

export type Bar = { t: number; o: number; h: number; l: number; c: number; v: number; session: string; slot: number; /** Final candle of its trading session. */ last?: boolean };

export type PatternId = "sweep" | "squeeze" | "volume" | "fib" | "level";
export type Dir = 1 | -1;
export type Result = "target" | "stop" | "time" | "open" | "none";

export type Signal = { pattern: PatternId; dir: Dir; i: number; level: number; stop: number; detail: number };
export type Trade = { entry: number; stop: number; target: number; exitIndex: number; result: Result; r: number | null };

export type Stat = {
  pattern: PatternId;
  dir: Dir;
  n: number;
  winRate: number | null;
  avgR: number | null;
  randomR: number | null;
  verdict: "few" | "better" | "worse" | "same";
};

export const TARGET_R = 2;
export const HORIZON = 24;
export const MIN_CASES = 30;
const PIVOT = 3;
const MIN_STOP_ATR = 1;
const COOLDOWN = 6;

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

export function atr(bars: Bar[], n = 14): (number | null)[] {
  const tr = bars.map((b, i) => (i === 0 ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c))));
  return tr.map((_, i) => (i < n - 1 ? null : mean(tr.slice(i - n + 1, i + 1))));
}

/** Volume-weighted average price, restarted every session. */
export function vwap(bars: Bar[]): number[] {
  let session = "";
  let pv = 0;
  let v = 0;
  return bars.map((b) => {
    if (b.session !== session) [session, pv, v] = [b.session, 0, 0];
    const typical = (b.h + b.l + b.c) / 3;
    pv += typical * b.v;
    v += b.v;
    return v > 0 ? pv / v : typical;
  });
}

/** Volume against the same time of day in the previous sessions: the open and
 *  the close always trade more, so a plain average would flag them every day. */
export function relativeVolume(bars: Bar[]): (number | null)[] {
  const bySlot = new Map<number, number[]>();
  return bars.map((b) => {
    const past = bySlot.get(b.slot) ?? [];
    const ratio = past.length >= 5 ? b.v / (mean(past) || Infinity) : null;
    bySlot.set(b.slot, [...past, b.v].slice(-20));
    return ratio;
  });
}

type Pivot = { i: number; price: number };

/** Swing highs and lows, each listed at the candle where it became known. */
export function pivots(bars: Bar[]): { highs: Pivot[]; lows: Pivot[] } {
  const highs: Pivot[] = [];
  const lows: Pivot[] = [];
  for (let p = PIVOT; p < bars.length - PIVOT; p++) {
    let high = true;
    let low = true;
    for (let k = 1; k <= PIVOT; k++) {
      if (!(bars[p].h > bars[p - k].h && bars[p].h >= bars[p + k].h)) high = false;
      if (!(bars[p].l < bars[p - k].l && bars[p].l <= bars[p + k].l)) low = false;
    }
    if (high) highs.push({ i: p, price: bars[p].h });
    if (low) lows.push({ i: p, price: bars[p].l });
  }
  return { highs, lows };
}

const known = (list: Pivot[], i: number) => list.filter((p) => p.i + PIVOT < i);

/** Price levels touched at least three times by swings still in view. */
export function levelAt(bars: Bar[], list: Pivot[], i: number, band: number, dir: Dir): { price: number; touches: number } | null {
  const recent = known(list, i).filter((p) => i - p.i <= 78);
  let best: { price: number; touches: number } | null = null;
  for (const p of recent) {
    const group = recent.filter((q) => Math.abs(q.price - p.price) <= band);
    if (group.length < 3) continue;
    const price = dir === 1 ? Math.max(...group.map((g) => g.price)) : Math.min(...group.map((g) => g.price));
    if (!best || group.length > best.touches) best = { price, touches: group.length };
  }
  return best;
}

export function detect(bars: Bar[]): Signal[] {
  const ranges = atr(bars);
  const rvol = relativeVolume(bars);
  const { highs, lows } = pivots(bars);
  const out: Signal[] = [];
  const last = new Map<string, number>();
  const usedSwing = new Set<string>();
  let squeezed = 0;

  const push = (s: Signal) => {
    const key = `${s.pattern}${s.dir}`;
    if (s.i - (last.get(key) ?? -COOLDOWN) < COOLDOWN) return;
    last.set(key, s.i);
    out.push(s);
  };

  for (let i = 20; i < bars.length; i++) {
    const b = bars[i];
    const a = ranges[i];
    if (!a) continue;

    // Squeeze breakout: Bollinger bands inside the Keltner channel, then a close outside them.
    const closes = bars.slice(i - 19, i + 1).map((x) => x.c);
    const sma = mean(closes);
    const sd = Math.sqrt(mean(closes.map((c) => (c - sma) ** 2)));
    if (squeezed >= 6) {
      if (b.c > sma + 2 * sd) push({ pattern: "squeeze", dir: 1, i, level: sma + 2 * sd, stop: sma, detail: squeezed });
      if (b.c < sma - 2 * sd) push({ pattern: "squeeze", dir: -1, i, level: sma - 2 * sd, stop: sma, detail: squeezed });
    }
    squeezed = 2 * sd < 1.5 * a ? squeezed + 1 : 0;

    // Liquidity sweep: price pokes beyond the latest intact swing and closes back.
    for (const dir of [1, -1] as Dir[]) {
      const swing = known(dir === 1 ? lows : highs, i).at(-1);
      if (!swing || i - swing.i > 60) continue;
      const intact = bars.slice(swing.i + 1, i).every((x) => (dir === 1 ? x.c >= swing.price : x.c <= swing.price));
      const swept = dir === 1 ? b.l < swing.price && b.c > swing.price : b.h > swing.price && b.c < swing.price;
      if (intact && swept) push({ pattern: "sweep", dir, i, level: swing.price, stop: dir === 1 ? b.l : b.h, detail: 0 });
    }

    // Volume surge with a wide candle.
    const ratio = rvol[i];
    if (ratio !== null && ratio >= 3 && Math.abs(b.c - b.o) >= 0.5 * a) {
      const dir: Dir = b.c > b.o ? 1 : -1;
      push({ pattern: "volume", dir, i, level: b.c, stop: dir === 1 ? b.l : b.h, detail: ratio });
    }

    // Fibonacci pullback: half to two thirds of the last leg given back, then a turn.
    for (const dir of [1, -1] as Dir[]) {
      const end = known(dir === 1 ? highs : lows, i).at(-1);
      if (!end) continue;
      const start = (dir === 1 ? lows : highs).filter((p) => p.i < end.i).at(-1);
      if (!start) continue;
      const leg = (end.price - start.price) * dir;
      const key = `${dir}:${start.i}:${end.i}`;
      if (leg < 3 * a || usedSwing.has(key)) continue;
      const since = bars.slice(end.i + 1, i + 1);
      const extreme = dir === 1 ? Math.min(...since.map((x) => x.l)) : Math.max(...since.map((x) => x.h));
      const depth = ((end.price - extreme) * dir) / leg;
      const turned = dir === 1 ? b.c > bars[i - 1].h : b.c < bars[i - 1].l;
      if (depth >= 0.5 && depth <= 0.66 && turned) {
        usedSwing.add(key);
        push({ pattern: "fib", dir, i, level: extreme, stop: extreme - dir * 0.1 * a, detail: depth });
      }
    }

    // Break of a level that had held at least three times.
    for (const dir of [1, -1] as Dir[]) {
      const level = levelAt(bars, dir === 1 ? highs : lows, i, 0.3 * a, dir);
      if (!level) continue;
      const broke = dir === 1 ? b.c > level.price && bars[i - 1].c <= level.price : b.c < level.price && bars[i - 1].c >= level.price;
      if (broke) push({ pattern: "level", dir, i, level: level.price, stop: level.price - dir * 0.75 * a, detail: level.touches });
    }
  }
  return out;
}

/** Enter at the next open; leave at the stop, at TARGET_R, or after HORIZON
 *  candles or the session close. A candle touching both counts as the stop. */
export function simulate(bars: Bar[], i: number, dir: Dir, stopPrice: number, a: number, cost: number): Trade | null {
  const first = bars[i + 1];
  if (!first || bars[i].last) return null;
  const entry = first.o;
  const risk = Math.max((entry - stopPrice) * dir, MIN_STOP_ATR * a);
  const stop = entry - dir * risk;
  const target = entry + dir * TARGET_R * risk;
  const net = (exit: number) => ((exit - entry) * dir - cost * entry) / risk;

  for (let j = i + 1; j < bars.length && j <= i + HORIZON; j++) {
    const b = bars[j];
    if (dir === 1 ? b.l <= stop : b.h >= stop) {
      const exit = dir === 1 ? Math.min(b.o, stop) : Math.max(b.o, stop); // a gap fills at the open
      return { entry, stop, target, exitIndex: j, result: "stop", r: net(exit) };
    }
    if (dir === 1 ? b.h >= target : b.l <= target) return { entry, stop, target, exitIndex: j, result: "target", r: net(target) };
    if (b.last || j === i + HORIZON) return { entry, stop, target, exitIndex: j, result: "time", r: net(b.c) };
  }
  return { entry, stop, target, exitIndex: bars.length - 1, result: "open", r: null };
}

/** Small seeded generator, so the same data always gives the same baseline. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function statistics(bars: Bar[], signals: Signal[], cost: number): Stat[] {
  const ranges = atr(bars);
  const bySlot = new Map<number, number[]>();
  bars.forEach((b, i) => {
    if (i >= 20) bySlot.set(b.slot, [...(bySlot.get(b.slot) ?? []), i]);
  });
  const rand = random(7);
  const out: Stat[] = [];

  for (const pattern of ["sweep", "squeeze", "volume", "fib", "level"] as PatternId[]) {
    for (const dir of [1, -1] as Dir[]) {
      const results: number[] = [];
      const baseline: number[] = [];
      for (const s of signals) {
        if (s.pattern !== pattern || s.dir !== dir) continue;
        const a = ranges[s.i] as number;
        const trade = simulate(bars, s.i, dir, s.stop, a, cost);
        if (!trade || trade.r === null) continue;
        results.push(trade.r);
        const riskInAtr = Math.abs(trade.entry - trade.stop) / a;
        const pool = bySlot.get(bars[s.i].slot) ?? [];
        for (let k = 0; k < 40 && pool.length; k++) {
          const j = pool[Math.floor(rand() * pool.length)];
          const aj = ranges[j];
          if (!aj || !bars[j + 1]) continue;
          const other = simulate(bars, j, dir, bars[j + 1].o - dir * riskInAtr * aj, aj, cost);
          if (other && other.r !== null) baseline.push(other.r);
        }
      }
      const n = results.length;
      if (!n) {
        out.push({ pattern, dir, n, winRate: null, avgR: null, randomR: null, verdict: "few" });
        continue;
      }
      const avgR = mean(results);
      const randomR = baseline.length ? mean(baseline) : null;
      const error = Math.sqrt(mean(results.map((r) => (r - avgR) ** 2)) / n);
      let verdict: Stat["verdict"] = "same";
      if (n < MIN_CASES || randomR === null) verdict = "few";
      else if (avgR - randomR > 2 * error && avgR > 0) verdict = "better";
      else if (randomR - avgR > 2 * error) verdict = "worse";
      out.push({ pattern, dir, n, winRate: results.filter((r) => r > 0).length / n, avgR, randomR, verdict });
    }
  }
  return out;
}
