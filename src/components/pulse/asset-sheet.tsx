"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Asset, BoardData, Index } from "@/lib/pulse/data";
import { fmtDate, level, Lines, money, pct, type Series } from "./charts";

const RANGES: [string, number][] = [["1M", 21], ["6M", 126], ["1Y", 252]];

export function AssetSheet({ data, symbol, now, onClose }: { data: BoardData; symbol: string; now: number; onClose: () => void }) {
  const [range, setRange] = useState(126);
  const [compare, setCompare] = useState(false);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      opener?.focus();
    };
  }, [onClose]);

  const asset: Asset | undefined = data.assets.find((a) => a.s === symbol);
  const index: Index | undefined = asset ? undefined : data.indices.find((a) => a.s === symbol);
  const item = asset ?? index;
  if (!item) return null;
  const spy = data.assets.find((a) => a.s === "SPY");
  const from = Math.max(0, now - range);
  const dates = data.dates.slice(from, now + 1);
  const values = item.c.slice(from, now + 1);
  const cmp = compare && !!spy && item.s !== "SPY";
  const rebased = (c: number[]) => (cmp ? c.map((v) => (v / c[0] - 1) * 100) : c);
  const series: Series[] = [{ name: item.s, color: "#3987e5", v: rebased(values) }];
  if (cmp) series.push({ name: "S&P 500 (SPY)", color: "#d95926", v: rebased(spy.c.slice(from, now + 1)) });
  const full = (v: number) => (index ? level(index.s, v) : money(v));
  const dayChange = (item.c[now] / item.c[Math.max(0, now - 1)] - 1) * 100;

  const returns = values.slice(1).map((v, k) => Math.log(v / values[k]));
  const mean = returns.reduce((p, x) => p + x, 0) / returns.length;
  const volatility = Math.sqrt((returns.reduce((p, x) => p + (x - mean) ** 2, 0) / (returns.length - 1)) * 252) * 100;
  const cells: [string, string][] = [["Change in range", pct((values[values.length - 1] / values[0] - 1) * 100)]];
  if (index) cells.push(["Range low", full(Math.min(...values))], ["Range high", full(Math.max(...values))]);
  else cells.push(["Volatility, yearly", `${volatility.toFixed(0)}%`], ["From range high", pct((values[values.length - 1] / Math.max(...values) - 1) * 100)]);
  if (asset?.score !== undefined) cells.push(["Alfia Score", String(asset.score)], ["Sharpe, 2 years", (asset.sharpe ?? 0).toFixed(2)]);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="sheet" role="dialog" aria-modal="true" aria-label={asset?.n ?? item.s}>
        <div className="sheet-head">
          <div>
            <b className="sheet-name">{asset ? `${asset.n} (${asset.s})` : item.s}</b>
            <div>
              <span className="price">{full(item.c[now])}</span>{" "}
              <span className={`num ${dayChange >= 0 ? "up" : "down"}`}>{pct(dayChange)} on {fmtDate(data.dates[now], false)}</span>
            </div>
          </div>
          <button type="button" ref={close} className="close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="bar2">
          <div className="seg" role="group" aria-label="Range">
            {RANGES.map(([label, days]) => (
              <button type="button" key={label} aria-pressed={range === days} onClick={() => setRange(days)}>{label}</button>
            ))}
          </div>
          {item.s !== "SPY" && spy && (
            <div className="seg">
              <button type="button" aria-pressed={compare} onClick={() => setCompare((c) => !c)}>Compare with S&amp;P 500</button>
            </div>
          )}
        </div>
        <Lines
          dates={dates}
          series={series}
          label={`History of ${asset?.n ?? item.s}`}
          format={(v, exact) => (cmp ? pct(v) : exact ? full(v) : v >= 1000 ? Math.round(v).toLocaleString("en-US") : v.toFixed(1))}
        />
        {cmp && (
          <div className="legend">
            {series.map((s) => (
              <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>
            ))}
          </div>
        )}
        <div className="stats">
          {cells.map(([k, v]) => (
            <div key={k}><span>{k}</span><b>{v}</b></div>
          ))}
        </div>
        {asset && <p><Link className="link" href={`/activos/${asset.s}`}>Full asset page →</Link></p>}
      </aside>
    </>
  );
}
