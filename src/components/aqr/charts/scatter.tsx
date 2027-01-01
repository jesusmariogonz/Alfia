"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWidth } from "./line-chart";
import { STATUS_LABEL, type Status } from "@/lib/aqr/ui/model";

export type Point = { code: string; name: string; status: Status; vol: number; cagr: number; href: string };

const COLOR: Partial<Record<Status, string>> = {
  validated: "var(--data-up)",
  mixed: "var(--gold)",
  inconclusive: "var(--gold)",
  rejected: "var(--data-down)",
};

function quantile(sorted: number[], q: number) {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];
}

/** Annualized return against volatility, one dot per backtested strategy. */
export function RiskReturn({ points }: { points: Point[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const router = useRouter();
  const height = 300;
  const pad = { top: 12, right: 14, bottom: 34, left: 46 };

  // Extreme values are pinned to the edge so the rest stays readable.
  const vols = points.map((p) => p.vol).sort((a, b) => a - b);
  const cagrs = points.map((p) => p.cagr).sort((a, b) => a - b);
  const maxVol = (quantile(vols, 0.96) || 0.1) * 1.1;
  const maxC = Math.max(quantile(cagrs, 0.96), 0.05) * 1.1;
  const minC = Math.min(quantile(cagrs, 0.04), -0.05) * 1.1;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const x = (v: number) => pad.left + (clamp(v, 0, maxVol) / maxVol) * (width - pad.left - pad.right);
  const y = (v: number) => pad.top + ((maxC - clamp(v, minC, maxC)) / (maxC - minC)) * (height - pad.top - pad.bottom);
  const clipped = points.filter((p) => p.vol > maxVol || p.cagr > maxC || p.cagr < minC).length;
  const statuses = [...new Set(points.map((p) => p.status))];
  const current = hover === null ? null : points[hover];

  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text">Return vs. risk</span>
        <span className="flex flex-wrap gap-3 text-[11px] text-text">
          {statuses.map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: COLOR[s] ?? "var(--text-muted)" }} />
              {STATUS_LABEL[s]}
            </span>
          ))}
        </span>
      </figcaption>
      <div ref={ref} className="relative">
        {width > 0 ? (
          <svg width={width} height={height} role="img" aria-label={`Return versus volatility of ${points.length} backtested strategies`} onPointerLeave={() => setHover(null)}>
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const c = minC + (maxC - minC) * f;
              const v = maxVol * f;
              return (
                <g key={f}>
                  <line x1={pad.left} x2={width - pad.right} y1={y(c)} y2={y(c)} stroke="var(--border)" opacity={0.55} />
                  <text x={pad.left - 8} y={y(c) + 3.5} textAnchor="end" fontSize={10} fill="var(--text-muted)">
                    {(c * 100).toFixed(0)}%
                  </text>
                  <text x={x(v)} y={height - 18} textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"} fontSize={10} fill="var(--text-muted)">
                    {(v * 100).toFixed(0)}%
                  </text>
                </g>
              );
            })}
            <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} stroke="var(--text-muted)" opacity={0.6} />
            <text x={width - pad.right} y={height - 4} textAnchor="end" fontSize={10} fill="var(--text-muted)">
              Volatility (annualized) →
            </text>
            <text x={10} y={pad.top} fontSize={10} fill="var(--text-muted)" transform={`rotate(-90 10 ${pad.top})`} textAnchor="end">
              CAGR →
            </text>
            {points.map((p, i) => (
              <g key={p.code} className="cursor-pointer" onPointerEnter={() => setHover(i)} onClick={() => router.push(p.href)}>
                <circle cx={x(p.vol)} cy={y(p.cagr)} r={12} fill="transparent" />
                <circle cx={x(p.vol)} cy={y(p.cagr)} r={hover === i ? 7 : 4.5} fill={COLOR[p.status] ?? "var(--text-muted)"} stroke="var(--surface-2)" strokeWidth={2} />
              </g>
            ))}
          </svg>
        ) : (
          <div style={{ height }} />
        )}
        {current && (
          <div
            className="pointer-events-none absolute z-10 w-52 rounded-lg border border-border bg-bg/95 p-2 text-[11px] shadow-xl"
            style={{ top: Math.min(y(current.cagr), height - 90), left: clamp(x(current.vol) - 104, 0, Math.max(width - 208, 0)) }}
          >
            <p className="font-data text-text-muted">
              {current.code} · {STATUS_LABEL[current.status]}
            </p>
            <p className="mt-0.5 line-clamp-2 text-text">{current.name}</p>
            <p className="mt-1 font-data text-text">
              CAGR {(current.cagr * 100).toFixed(1)}% · Vol {(current.vol * 100).toFixed(1)}%
            </p>
          </div>
        )}
      </div>
      <p className="mt-1 text-[11px] text-text-muted">
        Simulated backtests. Click a dot to open the evidence.
        {clipped > 0 && ` ${clipped} extreme value${clipped > 1 ? "s are" : " is"} pinned to the edge.`}
      </p>
    </figure>
  );
}
