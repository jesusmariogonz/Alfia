"use client";

import { useMemo, useState } from "react";
import { LineChart, type Line } from "./line-chart";
import { Columns } from "./bars";
import { Info } from "../info";
import {
  annualizedVol,
  drawdown,
  equity,
  histogram,
  monthlyReturns,
  positivePeriods,
  rollingVol,
  sharpe,
  sortino,
  totalReturn,
  yearlyReturns,
  type ReturnSeries,
} from "@/lib/aqr/ui/stats";
import type { TermKey } from "@/lib/aqr/ui/glossary";

export type Backtest = { code: string; color: string; periodsPerYear: number; series: ReturnSeries };

const PRESETS = [
  { label: "1Y", years: 1 },
  { label: "3Y", years: 3 },
  { label: "5Y", years: 5 },
  { label: "All", years: 0 },
];

function since(dates: string[], years: number): number {
  if (!years) return 0;
  const last = new Date(`${dates[dates.length - 1].slice(0, 10)}T00:00:00Z`);
  last.setUTCFullYear(last.getUTCFullYear() - years);
  const from = last.toISOString().slice(0, 10);
  const i = dates.findIndex((d) => d.slice(0, 10) >= from);
  return Math.max(i, 0);
}

const pct = (v: number | null, d = 1) => (v === null ? "—" : `${(v * 100).toFixed(d)}%`);
const num = (v: number | null) => (v === null ? "—" : v.toFixed(2));

/** Charts and window statistics for one backtest (against buy and hold) or a
 *  comparison of several. */
export function BacktestExplorer({ items }: { items: Backtest[] }) {
  const solo = items.length === 1;
  const dates = useMemo(() => [...new Set(items.flatMap((i) => i.series.dates))].sort(), [items]);
  const aligned = useMemo(
    () =>
      items.map((item) => {
        const at = new Map(item.series.dates.map((d, i) => [d, i]));
        return {
          ...item,
          strategy: dates.map((d) => (at.has(d) ? item.series.strategy[at.get(d)!] : null)),
          benchmark: dates.map((d) => (at.has(d) ? item.series.benchmark[at.get(d)!] : null)),
        };
      }),
    [items, dates],
  );

  const [preset, setPreset] = useState<string>("All");
  const [zoom, setZoom] = useState<[number, number] | null>(null);
  const years = PRESETS.find((p) => p.label === preset)?.years ?? 0;
  const [from, to] = zoom ?? [since(dates, years), dates.length - 1];
  const window = dates.slice(from, to + 1);

  const tracks = aligned.flatMap((item) => {
    const base = { code: item.code, ppy: item.periodsPerYear };
    const strategy = { ...base, name: solo ? "Strategy" : item.code, color: item.color, values: item.strategy.slice(from, to + 1) };
    return solo ? [strategy, { ...base, name: "Buy & hold", color: "var(--series-2)", values: item.benchmark.slice(from, to + 1) }] : [strategy];
  });

  // Each track is compounded only over the dates it actually covers.
  const line = (values: (number | null)[], transform: (r: number[]) => (number | null)[]): (number | null)[] => {
    const present = values.flatMap((v, i) => (v === null ? [] : [i]));
    const result = transform(present.map((i) => values[i]!));
    const out: (number | null)[] = values.map(() => null);
    present.forEach((i, k) => (out[i] = result[k]));
    return out;
  };
  const toLines = (transform: (r: number[], ppy: number) => (number | null)[], area?: boolean): Line[] =>
    tracks.map((t, i) => ({ name: t.name, color: t.color, area: area && i === 0 && solo, values: line(t.values, (r) => transform(r, t.ppy)) }));

  const stats = tracks.map((t) => {
    const r = t.values.filter((v): v is number => v !== null);
    const curve = equity(r);
    return {
      name: t.name,
      color: t.color,
      total: totalReturn(r),
      vol: annualizedVol(r, t.ppy),
      sharpe: sharpe(r, t.ppy),
      sortino: sortino(r, t.ppy),
      maxdd: r.length ? Math.min(...drawdown(curve)) : null,
      positive: positivePeriods(r),
    };
  });

  const COLS: { key: keyof (typeof stats)[number]; label: string; term: TermKey; format: (v: number | null) => string }[] = [
    { key: "total", label: "Total return", term: "totalReturn", format: pct },
    { key: "sharpe", label: "Sharpe", term: "sharpe", format: num },
    { key: "sortino", label: "Sortino", term: "sortino", format: num },
    { key: "vol", label: "Volatility", term: "vol", format: pct },
    { key: "maxdd", label: "Max drawdown", term: "maxDrawdown", format: pct },
    { key: "positive", label: "Positive periods", term: "positivePeriods", format: pct },
  ];

  const main = aligned[0];
  const mainReturns = tracks[0].values;
  const pairs = window.flatMap((d, i) => (mainReturns[i] === null ? [] : [[d, mainReturns[i]!] as const]));
  const mainDates = pairs.map((p) => p[0]);
  const mainValues = pairs.map((p) => p[1]);
  const yearly = yearlyReturns(mainDates, mainValues);
  const months = monthlyReturns(mainDates, mainValues);
  const bins = histogram(mainValues.filter((v) => v !== 0));

  const rollWindow = 63;
  const onZoom = (a: number, b: number) => {
    setZoom([from + a, from + b]);
    setPreset("");
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Period" className="flex rounded-lg border border-border p-0.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={preset === p.label && !zoom}
              onClick={() => {
                setPreset(p.label);
                setZoom(null);
              }}
              className={`min-h-8 rounded-md px-3 text-xs font-medium ${preset === p.label && !zoom ? "bg-primary/20 text-text" : "text-text-muted hover:text-text"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {zoom && (
          <button
            type="button"
            onClick={() => {
              setZoom(null);
              setPreset("All");
            }}
            className="min-h-8 rounded-lg border border-primary px-3 text-xs text-text"
          >
            Reset zoom
          </button>
        )}
        <p className="text-[11px] text-text-muted">
          {window[0]?.slice(0, 10)} to {window[window.length - 1]?.slice(0, 10)}
          <span className="hidden md:inline"> · drag on a chart to zoom</span>
        </p>
      </div>

      <div className="panel overflow-x-auto p-1">
        <table className="w-full text-right text-xs">
          <thead className="text-text-muted">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Selected period</th>
              {COLS.map((c) => (
                <th key={c.key} className="whitespace-nowrap px-3 py-2 font-medium">
                  <span className="inline-flex items-center gap-1">
                    {c.label} <Info term={c.term} />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-data">
            {stats.map((s) => (
              <tr key={s.name} className="border-t border-border">
                <th className="whitespace-nowrap px-3 py-2 text-left font-body font-medium text-text">
                  <span className="mr-2 inline-block h-2 w-3 rounded-sm" style={{ background: s.color }} />
                  {s.name}
                </th>
                {COLS.map((c) => (
                  <td key={c.key} className="px-3 py-2 text-text">
                    {c.format(s[c.key] as number | null)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel p-4">
        <LineChart title="Equity curve (cumulative return)" dates={window} lines={toLines((r) => equity(r).map((v) => v - 1))} height={280} onZoom={onZoom} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="panel p-4">
          <LineChart title="Drawdown" dates={window} lines={toLines((r) => drawdown(equity(r)), true)} height={200} onZoom={onZoom} />
        </div>
        <div className="panel p-4">
          <LineChart title="Volatility, rolling 63 periods (annualized)" dates={window} lines={toLines((r, ppy) => rollingVol(r, rollWindow, ppy))} height={200} onZoom={onZoom} />
        </div>
        <div className="panel p-4">
          <Columns
            title={`Return by year${solo ? "" : ` · ${main.code}`}`}
            items={yearly.map((y) => ({ label: y.year, value: y.value }))}
          />
        </div>
        <div className="panel p-4">
          <Columns
            title={`Distribution of daily returns${solo ? "" : ` · ${main.code}`}`}
            format="count"
            items={bins.map((b) => ({
              label: `${(((b.from + b.to) / 2) * 100).toFixed(1)}%`,
              tip: `${(b.from * 100).toFixed(2)}% to ${(b.to * 100).toFixed(2)}%`,
              value: b.count,
              color: (b.from + b.to) / 2 >= 0 ? "var(--data-up)" : "var(--data-down)",
            }))}
          />
          <p className="mt-1 text-[11px] text-text-muted">Days without a position are left out.</p>
        </div>
      </div>
      <details className="panel p-4">
        <summary className="cursor-pointer text-xs font-semibold text-text">Monthly returns table{solo ? "" : ` · ${main.code}`}</summary>
        <MonthlyTable months={months} />
      </details>
    </div>
  );
}

function MonthlyTable({ months }: { months: { month: string; value: number }[] }) {
  const years = [...new Set(months.map((m) => m.month.slice(0, 4)))];
  const by = new Map(months.map((m) => [m.month, m.value]));
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-right font-data text-[11px]">
        <thead className="text-text-muted">
          <tr>
            <th className="px-1.5 py-1 text-left font-medium">Year</th>
            {names.map((n) => (
              <th key={n} className="px-1.5 py-1 font-medium">
                {n}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {years.map((year) => (
            <tr key={year} className="border-t border-border">
              <th className="px-1.5 py-1 text-left text-text">{year}</th>
              {names.map((_, i) => {
                const v = by.get(`${year}-${String(i + 1).padStart(2, "0")}`);
                return (
                  <td key={i} className={`px-1.5 py-1 ${v === undefined ? "text-text-muted" : v > 0 ? "text-data-up" : v < 0 ? "text-data-down" : "text-text-muted"}`}>
                    {v === undefined ? "·" : (v * 100).toFixed(1)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
