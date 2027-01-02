"use client";

import { useEffect, useState } from "react";
import type { Scan, Timeframe } from "@/lib/scan/scan";
import { CandleChart } from "./candle-chart";
import { clock, explain, history, outcome, price, signedR, PATTERNS } from "./notes";

const TONE = { up: "text-data-up", down: "text-data-down", muted: "text-text-muted" };
const VERDICT = {
  few: { label: "Too few cases", tone: "text-text-muted" },
  better: { label: "Better than random", tone: "text-data-up" },
  worse: { label: "Worse than random", tone: "text-data-down" },
  same: { label: "No better than random", tone: "text-gold" },
};

export function ChartScan({ symbols }: { symbols: { symbol: string; name: string }[] }) {
  const [symbol, setSymbol] = useState("SPY");
  const [timeframe, setTimeframe] = useState<Timeframe>("5m");
  const [result, setResult] = useState<{ key: string; scan?: Scan; error?: string } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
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

  const loading = result?.key !== key;
  const scan = loading ? undefined : result?.scan;
  const latest = scan?.candles.at(-1);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-w-0 max-w-full items-center gap-2 text-sm text-text-muted">
          Asset
          <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text">
            {symbols.map((s) => (
              <option key={s.symbol} value={s.symbol}>{s.symbol} · {s.name}</option>
            ))}
          </select>
        </label>
        <div role="group" aria-label="Candle length" className="flex overflow-hidden rounded-lg border border-border">
          {(["5m", "15m"] as const).map((tf) => (
            <button key={tf} type="button" aria-pressed={timeframe === tf} onClick={() => setTimeframe(tf)} className={`px-3 py-2 text-sm ${timeframe === tf ? "bg-surface-2 font-semibold text-green-bright" : "text-text-muted hover:text-text"}`}>
              {tf}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setAttempt((a) => a + 1)} disabled={loading} className="rounded-lg border border-border px-3 py-2 text-sm text-text hover:border-green-bright disabled:opacity-50">
          {loading ? "Reading…" : "Refresh"}
        </button>
        {scan && latest && (
          <span className="ml-auto font-data text-sm text-text">
            {price(latest.c)}
            <span className="ml-2 text-xs text-text-muted">last closed candle {clock(latest.t, scan.timezone, true)}</span>
          </span>
        )}
      </div>

      {loading && <p className="card p-6 text-sm text-text-muted">Reading the candles…</p>}
      {!loading && result?.error && <p role="alert" className="card p-6 text-sm text-data-down">{result.error}</p>}

      {scan && (
        <>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="card min-w-0 p-3">
              <CandleChart scan={scan} selected={selected} onSelect={setSelected} />
            </div>
            <section aria-label="Pattern notes" className="flex max-h-[34rem] flex-col gap-2 overflow-y-auto">
              <p className="text-xs text-text-muted">{scan.notes.length ? "Newest first. Select a note to zoom in." : "No pattern appeared in the candles shown."}</p>
              {scan.notes.map((n, k) => ({ n, k })).reverse().map(({ n, k }) => {
                const o = outcome(n);
                return (
                  <button key={`${n.pattern}${n.dir}${n.i}`} type="button" aria-pressed={selected === k} onClick={() => setSelected(selected === k ? null : k)} className={`card shrink-0 p-3 text-left ${selected === k ? "border-green-bright" : ""}`}>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`text-sm font-semibold ${n.dir === 1 ? "text-data-up" : "text-data-down"}`}>
                        {k + 1}. {PATTERNS[n.pattern]} {n.dir === 1 ? "▲" : "▼"}
                      </span>
                      <span className="font-data text-xs text-text-muted">{clock(scan.candles[n.i].t, scan.timezone, true)}</span>
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-text">{explain(n)}</span>
                    <span className={`mt-1.5 block text-xs ${TONE[o.tone]}`}>{o.text}</span>
                    <span className="mt-1 block text-xs text-text-muted">{history(scan, n)}</span>
                  </button>
                );
              })}
            </section>
          </div>

          <section className="card p-4">
            <h2 className="font-display text-lg font-semibold text-text">How these patterns have done</h2>
            <p className="mt-1 text-xs leading-relaxed text-text-muted">
              {scan.symbol} {scan.timeframe} candles, {scan.history.sessions} sessions. Entry at the next candle&apos;s open, stop at the pattern&apos;s own level, target twice the risk (2R), closed after 24 candles{scan.timezone === "UTC" ? "" : " or at the session close"}. Costs of {(scan.cost * 100).toFixed(2)}% per round trip are subtracted. R is the amount risked.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-text-muted">
                    <th className="py-2 pr-3 font-medium">Pattern</th>
                    <th className="py-2 pr-3 text-right font-medium">Cases</th>
                    <th className="py-2 pr-3 text-right font-medium">Winners</th>
                    <th className="py-2 pr-3 text-right font-medium">Average</th>
                    <th className="py-2 pr-3 text-right font-medium">Random entry</th>
                    <th className="py-2 font-medium">Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {scan.stats.map((s) => (
                    <tr key={`${s.pattern}${s.dir}`} className="border-b border-border/50">
                      <td className="py-2 pr-3 text-text">{PATTERNS[s.pattern]} {s.dir === 1 ? "▲" : "▼"}</td>
                      <td className="py-2 pr-3 text-right font-data">{s.n}</td>
                      <td className="py-2 pr-3 text-right font-data">{s.winRate === null ? "—" : `${Math.round(s.winRate * 100)}%`}</td>
                      <td className="py-2 pr-3 text-right font-data">{s.avgR === null ? "—" : signedR(s.avgR)}</td>
                      <td className="py-2 pr-3 text-right font-data text-text-muted">{s.randomR === null ? "—" : signedR(s.randomR)}</td>
                      <td className={`py-2 ${VERDICT[s.verdict].tone}`}>{VERDICT[s.verdict].label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-text-muted">
              60 days is a short history and ten rows are checked at once, so one can look good by luck. Data: Yahoo Finance (unofficial, may be delayed). Educational content, not a recommendation.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
