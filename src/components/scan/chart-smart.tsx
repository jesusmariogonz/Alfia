"use client";

import { useEffect, useRef, useState } from "react";
import type { Scan, Timeframe } from "@/lib/scan/scan";
import { CandleChart } from "./candle-chart";
import { clock, explain, history, outcome, price, signedR, PATTERNS } from "./notes";

const TONE = { up: "text-data-up", down: "text-data-down", muted: "text-text-muted" };
/** Only the most recent patterns get a number and a card; more would bury the chart. */
const SHOWN = 12;

export function ChartSmart({ symbols }: { symbols: { symbol: string; name: string }[] }) {
  const [symbol, setSymbol] = useState("SPY");
  const [timeframe, setTimeframe] = useState<Timeframe>("5m");
  const [result, setResult] = useState<{ key: string; scan?: Scan; error?: string } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const cards = useRef<HTMLDivElement>(null);
  const key = `${symbol}-${timeframe}-${attempt}`;

  useEffect(() => {
    let alive = true;
    const done = (value: { scan?: Scan; error?: string }) => {
      if (!alive) return;
      setResult({ key, ...value });
      setSelected(null);
    };
    fetch(`/api/scan?symbol=${symbol}&tf=${timeframe}`)
      .then(async (res) => {
        const json = await res.json();
        done(res.ok ? { scan: json } : { error: json.error ?? "Could not read this chart." });
      })
      .catch(() => done({ error: "Could not reach Alfia. Check your connection." }));
    return () => {
      alive = false;
    };
  }, [symbol, timeframe, key]);

  useEffect(() => {
    const box = cards.current;
    const card = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && card) box.scrollTo({ left: card.offsetLeft - box.offsetLeft, behavior: "smooth" });
  }, [selected]);

  const loading = result?.key !== key;
  const scan = loading ? undefined : result?.scan;
  const latest = scan?.candles.at(-1);
  const from = scan ? Math.max(0, scan.notes.length - SHOWN) : 0;
  const scale = scan ? Math.max(0.1, ...scan.stats.flatMap((s) => [Math.abs(s.avgR ?? 0), Math.abs(s.randomR ?? 0)])) : 1;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-w-0 max-w-full items-center gap-2 text-sm text-text-muted">
          Asset
          <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="w-full min-w-0 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text">
            {symbols.map((s) => (
              <option key={s.symbol} value={s.symbol}>{s.symbol} · {s.name}</option>
            ))}
          </select>
        </label>
        <div role="group" aria-label="Candle size" className="flex gap-0.5 rounded-full border border-border bg-surface p-0.5">
          {(["5m", "15m"] as const).map((tf) => (
            <button key={tf} type="button" aria-pressed={timeframe === tf} onClick={() => setTimeframe(tf)} className={`rounded-full px-3.5 py-1 text-sm ${timeframe === tf ? "bg-green-bright font-semibold text-bg" : "text-text-muted hover:text-text"}`}>
              {tf}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setAttempt((a) => a + 1)} disabled={loading} className="rounded-full border border-border px-3 py-1.5 text-sm text-text hover:border-green-bright disabled:opacity-50">
          {loading ? "Reading…" : "Refresh"}
        </button>
        {scan && latest && (
          <span className="ml-auto font-data text-sm text-text">
            {price(latest.c)}
            <span className="ml-2 text-xs text-text-muted">{clock(latest.t, scan.timezone, true)}</span>
          </span>
        )}
      </div>

      {loading && <p className="text-sm text-text-muted">Reading the candles…</p>}
      {!loading && result?.error && <p role="alert" className="text-sm text-data-down">{result.error}</p>}

      {scan && (
        <>
          <CandleChart scan={scan} from={from} selected={selected} onSelect={setSelected} />
          {from > 0 && <p className="text-xs text-text-muted">Showing the latest {SHOWN} of {scan.notes.length} patterns.</p>}
          <div ref={cards} className="flex snap-x gap-2 overflow-x-auto pb-1" aria-label="Pattern notes">
            {!scan.notes.length && <p className="text-sm text-text-muted">No pattern appeared in the candles shown.</p>}
            {scan.notes.map((n, k) => ({ n, k })).slice(from).reverse().map(({ n, k }) => {
              const o = outcome(n);
              return (
                <button key={`${n.pattern}${n.dir}${n.i}`} type="button" aria-pressed={selected === k} onClick={() => setSelected(selected === k ? null : k)} className={`w-[min(82%,18rem)] shrink-0 snap-start rounded-xl border bg-surface-2 p-3 text-left ${selected === k ? "border-text" : "border-border"}`}>
                  <span className={`block text-sm font-semibold ${n.dir === 1 ? "text-data-up" : "text-data-down"}`}>
                    {k - from + 1}. {PATTERNS[n.pattern]} {n.dir === 1 ? "▲" : "▼"}
                  </span>
                  <span className="block font-data text-xs text-text-muted">{clock(scan.candles[n.i].t, scan.timezone, true)}</span>
                  <span className="mt-1.5 block text-xs leading-relaxed text-text">{explain(n)}</span>
                  <span className={`mt-1.5 block text-xs ${TONE[o.tone]}`}>{o.text}</span>
                  <span className="mt-1 block text-xs text-text-muted">{history(scan, n)}</span>
                </button>
              );
            })}
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-text">How these patterns have done</h3>
            <p className="mt-1 text-xs leading-relaxed text-text-muted">
              {scan.symbol} {scan.timeframe}, {scan.history.sessions} sessions. The bar is the average result per trade after costs of {(scan.cost * 100).toFixed(2)}% per round trip; the white mark is entering at random. R is the amount risked.
            </p>
            <div className="mt-2">
              {scan.stats.map((s) => (
                <div key={`${s.pattern}${s.dir}`} className="grid grid-cols-[minmax(0,9.5rem)_1fr_3.5rem] items-center gap-2 border-t border-border py-1.5 text-xs">
                  <span className="text-text">
                    {PATTERNS[s.pattern]} {s.dir === 1 ? "▲" : "▼"}
                    <span className="block text-text-muted">{s.n} cases</span>
                  </span>
                  <span className="relative h-[18px]">
                    <span className="absolute inset-y-0 left-1/2 w-px bg-text-muted" />
                    {s.avgR !== null && (
                      <span className={`absolute top-[3px] h-3 rounded-[3px] ${s.avgR >= 0 ? "left-1/2 bg-data-up" : "right-1/2 bg-data-down"}`} style={{ width: `${(Math.abs(s.avgR) / scale) * 50}%` }} />
                    )}
                    {s.randomR !== null && <span className="absolute top-0 -ml-px h-[18px] w-[3px] rounded-sm bg-text" style={{ left: `${50 + (s.randomR / scale) * 50}%` }} />}
                  </span>
                  <span className="text-right font-data text-text">{s.avgR === null ? "—" : signedR(s.avgR)}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-text-muted">
              Fixed rules, not validated as research hypotheses. 60 days is a short history and ten rows are checked at once, so one can look good by luck. Data: Yahoo Finance (may be delayed).
            </p>
          </div>
        </>
      )}
    </div>
  );
}
