"use client";

import { useEffect, useRef, useState } from "react";

export type Line = { name: string; color: string; values: (number | null)[]; area?: boolean };

const PAD = { top: 10, right: 12, bottom: 24, left: 52 };

function ticks(min: number, max: number, count = 4): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag * 10;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Time-series chart with crosshair, tooltip, legend toggles and drag-to-zoom
 *  (mouse). Values are fractions and are shown as percentages. */
export function LineChart({
  title,
  dates,
  lines,
  height = 240,
  onZoom,
}: {
  title: string;
  dates: string[];
  lines: Line[];
  height?: number;
  onZoom?: (from: number, to: number) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [pointed, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);

  const visible = lines.filter((l) => !hidden.includes(l.name));
  let min = 0;
  let max = 0;
  for (const l of visible) {
    for (const v of l.values) {
      if (v === null) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  if (min === max) max = min + 0.01;

  const inner = Math.max(width - PAD.left - PAD.right, 10);
  const plot = height - PAD.top - PAD.bottom;
  const n = dates.length;
  // Zooming shortens the series under the pointer, so an old index can be out of range.
  const hover = pointed !== null && pointed < n ? pointed : null;
  const x = (i: number) => PAD.left + (n > 1 ? (i / (n - 1)) * inner : inner / 2);
  const y = (v: number) => PAD.top + ((max - v) / (max - min)) * plot;

  const path = (values: (number | null)[]) => {
    let d = "";
    let pen = false;
    values.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const indexAt = (clientX: number, box: DOMRect) => Math.max(0, Math.min(n - 1, Math.round(((clientX - box.left - PAD.left) / inner) * (n - 1))));

  const yTicks = ticks(min, max);
  const decimals = max - min < 0.08 ? 1 : 0;
  const xCount = width < 420 ? 3 : 5;
  const xTicks = n > 1 ? Array.from({ length: xCount }, (_, i) => Math.round((i / (xCount - 1)) * (n - 1))) : [];
  const longSpan = n > 400;
  const xLabel = (d: string) =>
    new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
      timeZone: "UTC",
      ...(longSpan ? { month: "short", year: "2-digit" } : { month: "short", day: "numeric" }),
    });

  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text">{title}</span>
        {lines.length > 1 && (
          <span className="flex flex-wrap gap-2">
            {lines.map((l) => {
              const off = hidden.includes(l.name);
              return (
                <button
                  key={l.name}
                  type="button"
                  aria-pressed={!off}
                  onClick={() => setHidden((h) => (off ? h.filter((x) => x !== l.name) : visible.length > 1 ? [...h, l.name] : h))}
                  className={`flex items-center gap-1.5 text-[11px] ${off ? "text-text-muted line-through" : "text-text"}`}
                >
                  <span className="h-2 w-3 rounded-sm" style={{ background: off ? "var(--border)" : l.color }} />
                  {l.name}
                </button>
              );
            })}
          </span>
        )}
      </figcaption>
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`${title}: ${visible.map((l) => l.name).join(", ")}`}
            style={{ touchAction: "pan-y" }}
            className={onZoom ? "cursor-crosshair select-none" : "select-none"}
            onPointerMove={(e) => setHover(indexAt(e.clientX, e.currentTarget.getBoundingClientRect()))}
            onPointerLeave={() => {
              setHover(null);
              setDrag(null);
            }}
            onPointerDown={(e) => {
              const i = indexAt(e.clientX, e.currentTarget.getBoundingClientRect());
              setHover(i);
              if (onZoom && e.pointerType === "mouse") setDrag(i);
            }}
            onPointerUp={() => {
              if (onZoom && drag !== null && hover !== null && Math.abs(hover - drag) > 5) {
                onZoom(Math.min(drag, hover), Math.max(drag, hover));
                setHover(null);
              }
              setDrag(null);
            }}
          >
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={t === 0 ? 1.5 : 1} opacity={t === 0 ? 1 : 0.55} />
                <text x={PAD.left - 8} y={y(t) + 3.5} textAnchor="end" fontSize={10} fill="var(--text-muted)">
                  {(t * 100).toFixed(decimals)}%
                </text>
              </g>
            ))}
            {xTicks.map((i, k) => (
              <text key={i} x={x(i)} y={height - 7} textAnchor={k === 0 ? "start" : k === xTicks.length - 1 ? "end" : "middle"} fontSize={10} fill="var(--text-muted)">
                {xLabel(dates[i])}
              </text>
            ))}
            {drag !== null && hover !== null && (
              <rect x={x(Math.min(drag, hover))} y={PAD.top} width={Math.abs(x(hover) - x(drag))} height={plot} fill="var(--primary)" opacity={0.15} />
            )}
            {visible.map((l) => (
              <g key={l.name}>
                {l.area && (
                  <path d={`${path(l.values)}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={l.color} opacity={0.14} />
                )}
                <path d={path(l.values)} fill="none" stroke={l.color} strokeWidth={1.8} strokeLinejoin="round" />
              </g>
            ))}
            {hover !== null && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plot} stroke="var(--text-muted)" strokeDasharray="3 3" />
                {visible.map((l) =>
                  l.values[hover] === null ? null : (
                    <circle key={l.name} cx={x(hover)} cy={y(l.values[hover]!)} r={4} fill={l.color} stroke="var(--surface-2)" strokeWidth={2} />
                  ),
                )}
              </g>
            )}
          </svg>
        )}
        {width === 0 && <div style={{ height }} />}
        {hover !== null && width > 0 && (
          <div
            className="pointer-events-none absolute top-1 z-10 min-w-36 rounded-lg border border-border bg-bg/95 p-2 text-[11px] shadow-xl"
            style={x(hover) > width / 2 ? { right: width - x(hover) + 10 } : { left: x(hover) + 10 }}
          >
            <p className="text-text-muted">{dates[hover].replace("T", " ")}</p>
            {visible.map((l) => (
              <p key={l.name} className="mt-1 flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                  {l.name}
                </span>
                <span className="font-data text-text">{l.values[hover] === null ? "—" : `${(l.values[hover]! * 100).toFixed(2)}%`}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}
