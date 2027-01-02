"use client";

import { useState } from "react";

export const fmtDate = (d: string, year = true) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: year ? "numeric" : undefined, timeZone: "UTC" });
export const pct = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 1)}%`;
export const money = (v: number) => {
  const digits = v >= 10000 ? 0 : 2;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};
export const level = (name: string, v: number) =>
  name === "US 10Y" ? `${v.toFixed(3)}%` : v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const RISK_LEVELS: [number, string, string][] = [
  [20, "Very low", "#16a34a"],
  [40, "Low", "#84cc16"],
  [60, "Moderate", "#eab308"],
  [80, "High", "#f97316"],
  [100, "Extreme", "#dc2626"],
];
export const riskLevel = (v: number) => RISK_LEVELS.find((l) => v <= l[0]) ?? RISK_LEVELS[4];

const polar = (v: number) => `${100 - 78 * Math.cos((v / 100) * Math.PI)} ${100 - 78 * Math.sin((v / 100) * Math.PI)}`;

export function Gauge({ value, colors, label }: { value: number; colors: string[]; label: string }) {
  return (
    <svg className="gauge" viewBox="0 0 200 112" role="img" aria-label={label}>
      <g fill="none" strokeWidth="22">
        {colors.map((color, i) => (
          <path key={color} stroke={color} d={`M${polar(i * 20 + 0.6)} A78 78 0 0 1 ${polar((i + 1) * 20 - 0.6)}`} />
        ))}
      </g>
      <g className="needle" style={{ transform: `rotate(${value * 1.8 - 90}deg)` }}>
        <line x1="100" y1="100" x2="100" y2="28" stroke="var(--text)" strokeWidth="3" strokeLinecap="round" />
      </g>
      <circle cx="100" cy="100" r="7" fill="var(--text)" />
    </svg>
  );
}

export function Area({ values, height = 52 }: { values: number[]; height?: number }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const color = values[values.length - 1] >= values[0] ? "var(--up)" : "var(--down)";
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 200},${48 - ((v - lo) / (hi - lo || 1)) * 40}`).join(" ");
  return (
    <svg className="area" viewBox="0 0 200 52" preserveAspectRatio="none" style={{ height }} aria-hidden="true">
      <polygon fill={color} opacity="0.14" points={`0,52 ${points} 200,52`} />
      <polyline fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" points={points} />
    </svg>
  );
}

export type Series = { name: string; color: string; v: number[] };

/** Line chart with a crosshair: the risk history and the asset sheet. */
export function Lines({ dates, series, format, height = 210, mark, label }: {
  dates: string[];
  series: Series[];
  format: (v: number, exact?: boolean) => string;
  height?: number;
  mark?: number;
  label: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = dates.length;
  if (n < 2) return null;
  const W = 420;
  const R = 52;
  const all = series.flatMap((s) => s.v);
  const pad = (Math.max(...all) - Math.min(...all)) * 0.08 || 1;
  const lo = Math.min(...all) - pad;
  const hi = Math.max(...all) + pad;
  const x = (k: number) => (k / (n - 1)) * (W - R);
  const y = (v: number) => height - 20 - ((v - lo) / (hi - lo)) * (height - 30);
  const at = hover === null ? null : Math.min(hover, n - 1);
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    setHover(Math.max(0, Math.min(n - 1, Math.round((px / (W - R)) * (n - 1)))));
  };

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
        {[0.1, 0.5, 0.9].map((q) => {
          const v = lo + (hi - lo) * q;
          return (
            <g key={q}>
              <line x1="0" x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" />
              <text x={W - R + 6} y={y(v) + 4} fill="var(--muted)" fontSize="11">{format(v)}</text>
            </g>
          );
        })}
        {series.map((s) => (
          <g key={s.name}>
            <polyline fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" points={s.v.map((v, k) => `${x(k)},${y(v)}`).join(" ")} />
            <circle cx={x(mark ?? n - 1)} cy={y(s.v[mark ?? n - 1])} r="4" fill={s.color} stroke="var(--surface)" strokeWidth="2" />
          </g>
        ))}
        {at !== null && <line x1={x(at)} x2={x(at)} y1="6" y2={height - 20} stroke="var(--muted)" pointerEvents="none" />}
        <text x="0" y={height - 4} fill="var(--muted)" fontSize="11">{fmtDate(dates[0])}</text>
        <text x={W - R} y={height - 4} textAnchor="end" fill="var(--muted)" fontSize="11">{fmtDate(dates[n - 1])}</text>
      </svg>
      {at !== null && (
        <div className="tip" style={at > n / 2 ? { left: 0 } : { right: 0 }}>
          {fmtDate(dates[at])}
          {series.map((s) => (
            <div key={s.name}>
              {s.name} <b className="num">{format(s.v[at], true)}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Bars({ rows, max }: { rows: [string, number, string?][]; max: number }) {
  return (
    <div>
      {rows.map(([name, v, text]) => (
        <div className="hbar" key={name}>
          <span>{name}</span>
          <span className="track">
            <i style={{ width: `${(Math.abs(v) / max) * 100}%`, background: v >= 0 ? "var(--up)" : "var(--down)", ...(v >= 0 ? { left: 0 } : { right: 0, transformOrigin: "right" }) }} />
          </span>
          <b className="num">{text ?? pct(v)}</b>
        </div>
      ))}
    </div>
  );
}

/** Up and down columns around a zero line. */
export function Columns({ rows }: { rows: [string, number][] }) {
  const max = Math.max(0.1, ...rows.map(([, v]) => Math.abs(v)));
  return (
    <div className="cols">
      {rows.map(([name, v]) => {
        const bar = <i style={{ height: Math.max(4, (Math.abs(v) / max) * 56), background: v >= 0 ? "var(--up)" : "var(--down)" }} />;
        const text = <b>{pct(v)}</b>;
        return (
          <div className="col" key={name}>
            <div className="top">{v >= 0 && <>{text}{bar}</>}</div>
            <div className="bottom">{v < 0 && <>{bar}{text}</>}</div>
            <span>{name}</span>
          </div>
        );
      })}
    </div>
  );
}
