"use client";

import Link from "next/link";
import { useState } from "react";
import { useWidth } from "./line-chart";

/** Horizontal bars around zero, one labelled row each. */
export function DivergingBars({
  rows,
  format = "number",
}: {
  rows: { key: string; label: string; sub?: string; value: number; href?: string }[];
  format?: "number" | "pct";
}) {
  const limit = Math.max(...rows.map((r) => Math.abs(r.value)), 0.0001);
  const show = (v: number) => `${v > 0 ? "+" : ""}${format === "pct" ? `${(v * 100).toFixed(1)}%` : v.toFixed(2)}`;
  return (
    <ul className="flex flex-col gap-1">
      {rows.map((r) => {
        const body = (
          <>
            <span className="line-clamp-2 min-w-0 flex-1 text-xs text-text">
              {r.label}
              {r.sub && <span className="ml-2 text-text-muted">{r.sub}</span>}
            </span>
            <span className="relative h-3 w-20 shrink-0 sm:w-28 2xl:w-48" aria-hidden>
              <span className="absolute left-1/2 top-[-3px] h-[18px] w-px bg-border" />
              <span
                className={`absolute top-0 h-3 ${r.value >= 0 ? "left-1/2 rounded-r bg-data-up" : "right-1/2 rounded-l bg-data-down"}`}
                style={{ width: `${(Math.abs(r.value) / limit) * 50}%` }}
              />
            </span>
            <span className="w-14 shrink-0 text-right font-data text-xs text-text">{show(r.value)}</span>
          </>
        );
        return (
          <li key={r.key}>
            {r.href ? (
              <Link href={r.href} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-primary/10">
                {body}
              </Link>
            ) : (
              <div className="flex items-center gap-3 px-2 py-1.5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Vertical bars around zero (returns by year, walk-forward blocks, histogram). */
export function Columns({
  title,
  items,
  height = 180,
  format = "pct",
}: {
  title: string;
  items: { label: string; value: number; tip?: string; color?: string }[];
  height?: number;
  format?: "pct" | "number" | "count";
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const show = (v: number) => (format === "pct" ? `${(v * 100).toFixed(1)}%` : format === "count" ? String(v) : v.toFixed(2));
  const max = Math.max(0, ...items.map((i) => i.value));
  const min = Math.min(0, ...items.map((i) => i.value));
  const span = max - min || 1;
  const top = 8;
  const plot = height - top - 20;
  const slot = items.length ? width / items.length : 0;
  const y = (v: number) => top + ((max - v) / span) * plot;
  const every = Math.max(1, Math.ceil(44 / Math.max(slot, 1)));

  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-text">{title}</span>
        <span className="font-data text-text-muted">
          {hover !== null && items[hover] ? `${items[hover].tip ?? items[hover].label}: ${show(items[hover].value)}` : ""}
        </span>
      </figcaption>
      <div ref={ref}>
        {width > 0 ? (
          <svg width={width} height={height} role="img" aria-label={`${title}. ${items.map((i) => `${i.tip ?? i.label}: ${show(i.value)}`).join("; ")}`} onPointerLeave={() => setHover(null)}>
            {items.map((item, i) => {
              const h = Math.max(Math.abs(y(item.value) - y(0)), item.value === 0 ? 0 : 1);
              return (
                <g key={`${item.label}-${i}`} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
                  <rect x={i * slot} y={0} width={slot} height={height} fill="transparent" />
                  <rect
                    x={i * slot + Math.min(2, slot * 0.15)}
                    y={item.value >= 0 ? y(0) - h : y(0)}
                    width={Math.max(slot - Math.min(4, slot * 0.3), 1)}
                    height={h}
                    rx={Math.min(3, slot / 6)}
                    fill={item.color ?? (item.value >= 0 ? "var(--data-up)" : "var(--data-down)")}
                    opacity={hover === null || hover === i ? 1 : 0.5}
                  />
                  {i % every === 0 && (
                    <text x={Math.min(Math.max(i * slot + slot / 2, 18), width - 18)} y={height - 6} textAnchor="middle" fontSize={10} fill="var(--text-muted)">
                      {item.label}
                    </text>
                  )}
                </g>
              );
            })}
            <line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke="var(--border)" />
          </svg>
        ) : (
          <div style={{ height }} />
        )}
      </div>
    </figure>
  );
}
