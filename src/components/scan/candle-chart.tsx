"use client";

import { useEffect, useRef, useState } from "react";
import type { Scan } from "@/lib/scan/scan";
import { clock, price, PATTERNS } from "./notes";

const HEIGHT = 320;
const VOLUME = 56;
const RIGHT = 58;
const BOTTOM = 20;

/** Candles, volume, VWAP, levels and numbered notes. Selecting a note zooms in
 *  and shows its entry, stop and target. */
export function CandleChart({ scan, from = 0, selected, onSelect }: { scan: Scan; from?: number; selected: number | null; onSelect: (i: number | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const note = selected === null ? null : scan.notes[selected];
  const first = note ? Math.max(0, note.i - 30) : 0;
  const last = note ? Math.min(scan.candles.length - 1, Math.max(note.trade?.exitIndex ?? note.i, note.i) + 12) : scan.candles.length - 1;
  const view = scan.candles.slice(first, last + 1);

  const extra = note?.trade ? [note.trade.entry, note.trade.stop, note.trade.target] : [];
  const lows = [...view.map((c) => c.l), ...extra];
  const highs = [...view.map((c) => c.h), ...extra];
  const min = Math.min(...lows);
  const max = Math.max(...highs);
  const pad = (max - min) * 0.08 || max * 0.001;
  const maxVolume = Math.max(1, ...view.map((c) => c.v));

  const plot = Math.max(width - RIGHT, 0);
  const step = plot / view.length;
  const x = (i: number) => (i - first + 0.5) * step;
  const priceBottom = HEIGHT - VOLUME - BOTTOM;
  const y = (v: number) => 10 + ((max + pad - v) / (max - min + 2 * pad)) * (priceBottom - 10);
  const inView = (i: number) => i >= first && i <= last;
  const ticks = [0, 1, 2, 3, 4].map((k) => min + ((max - min) * k) / 4);
  const labels = Math.max(2, Math.floor(plot / 90));
  const multiDay = new Date(view[0].t * 1000).toDateString() !== new Date(view[view.length - 1].t * 1000).toDateString();
  const h = hover === null ? null : scan.candles[hover];

  return (
    <div ref={box} className="relative w-full">
      <p className="h-5 truncate font-data text-xs text-text-muted" aria-live="off">
        {h ? `${clock(h.t, scan.timezone, true)} · O ${price(h.o)} · H ${price(h.h)} · L ${price(h.l)} · C ${price(h.c)} · Vol ${h.v.toLocaleString("en-US")}` : "Hover or touch the chart to read a candle."}
      </p>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`${scan.symbol} ${scan.timeframe} candles with ${scan.notes.length} pattern notes`}
          className="touch-pan-y select-none"
          onPointerMove={(e) => {
            const i = first + Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / step);
            setHover(inView(i) ? i : null);
          }}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((v) => (
            <g key={v}>
              <line x1={0} x2={plot} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth={1} opacity={0.5} />
              <text x={plot + 6} y={y(v) + 4} fill="var(--text-muted)" fontSize={11}>{price(v)}</text>
            </g>
          ))}

          {scan.levels.filter((l) => l.price >= min && l.price <= max).map((l) => (
            <g key={l.side}>
              <line x1={0} x2={plot} y1={y(l.price)} y2={y(l.price)} stroke="var(--gold)" strokeWidth={1.5} />
              <text x={4} y={y(l.price) - 5} fill="var(--gold)" fontSize={11}>
                {l.side === "resistance" ? "Resistance" : "Support"} {price(l.price)} · {l.touches} touches
              </text>
            </g>
          ))}

          {view.map((c, k) => {
            const i = first + k;
            const color = c.c >= c.o ? "var(--data-up)" : "var(--data-down)";
            const body = Math.max(step * 0.65, 1);
            return (
              <g key={c.t}>
                <line x1={x(i)} x2={x(i)} y1={y(c.h)} y2={y(c.l)} stroke={color} strokeWidth={1} />
                <rect x={x(i) - body / 2} width={body} y={y(Math.max(c.o, c.c))} height={Math.max(Math.abs(y(c.o) - y(c.c)), 1)} fill={color} />
                <rect x={x(i) - body / 2} width={body} y={HEIGHT - BOTTOM - (c.v / maxVolume) * VOLUME} height={(c.v / maxVolume) * VOLUME} fill={color} opacity={0.4} />
              </g>
            );
          })}

          <polyline fill="none" stroke="var(--accent)" strokeWidth={1.5} points={view.map((c, k) => `${x(first + k)},${y(c.vwap)}`).join(" ")} />

          {note?.trade && (
            <g>
              {([["Entry", note.trade.entry, "var(--text)"], ["Stop", note.trade.stop, "var(--data-down)"], ["2R target", note.trade.target, "var(--data-up)"]] as const).map(([label, v, color]) => (
                <g key={label}>
                  <line x1={x(note.i)} x2={note.trade!.r === null ? plot : x(Math.max(note.trade!.exitIndex, note.i + 1))} y1={y(v)} y2={y(v)} stroke={color} strokeWidth={1.5} strokeDasharray="5 4" />
                  <text x={Math.min(x(note.i), plot - 100)} y={y(v) - 4} fill={color} fontSize={11}>{label} {price(v)}</text>
                </g>
              ))}
            </g>
          )}

          {scan.notes.map((n, k) => {
            if (k < from || !inView(n.i) || (selected !== null && selected !== k)) return null;
            const c = scan.candles[n.i];
            const up = n.dir === 1;
            const cy = Math.min(Math.max(up ? y(c.l) + 14 : y(c.h) - 14, 10), priceBottom + 4);
            const color = up ? "var(--data-up)" : "var(--data-down)";
            const cx = Math.max(x(n.i), 9);
            return (
              <g key={`${n.pattern}${n.dir}${n.i}`} className="cursor-pointer" onClick={() => onSelect(selected === k ? null : k)}>
                <title>{`${PATTERNS[n.pattern]} (${up ? "up" : "down"})`}</title>
                <circle cx={cx} cy={cy} r={12} fill="transparent" />
                <circle cx={cx} cy={cy} r={8} fill="var(--bg)" stroke={color} strokeWidth={1.5} />
                <text x={cx} y={cy + 3.5} textAnchor="middle" fill={color} fontSize={10} fontWeight={700}>{k - from + 1}</text>
              </g>
            );
          })}

          {Array.from({ length: labels }, (_, k) => first + Math.floor(((k + 0.5) * view.length) / labels)).map((i) => (
            <text key={i} x={x(i)} y={HEIGHT - 5} textAnchor="middle" fill="var(--text-muted)" fontSize={11}>
              {clock(scan.candles[i].t, scan.timezone, multiDay)}
            </text>
          ))}

          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={10} y2={HEIGHT - BOTTOM} stroke="var(--text-muted)" strokeWidth={1} opacity={0.5} />}
        </svg>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
        <span><span className="mr-1.5 inline-block h-0.5 w-4 bg-accent align-middle" />VWAP</span>
        <span><span className="mr-1.5 inline-block h-0.5 w-4 bg-gold align-middle" />Level touched 3+ times</span>
        <span><span className="text-data-up">Green</span> note: upward pattern</span>
        <span><span className="text-data-down">Red</span> note: downward pattern</span>
        {selected !== null && (
          <button type="button" onClick={() => onSelect(null)} className="ml-auto rounded-md border border-border px-2 py-1 text-text hover:border-green-bright">
            Show whole chart
          </button>
        )}
      </div>
    </div>
  );
}
