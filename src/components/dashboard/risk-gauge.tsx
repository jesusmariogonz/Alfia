"use client";

import { useEffect, useRef, useState } from "react";
import { NIVELES } from "@/lib/analytics/risk-meter";

const CX = 110;
const CY = 108;
const R = 86;
const RI = 62;

function punto(f: number, r: number): [number, number] {
  const a = Math.PI * (1 - f);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
}

function arco(f0: number, f1: number): string {
  const [x0, y0] = punto(f0, R);
  const [x1, y1] = punto(f1, R);
  const [x2, y2] = punto(f1, RI);
  const [x3, y3] = punto(f0, RI);
  return `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1} L ${x2} ${y2} A ${RI} ${RI} 0 0 0 ${x3} ${y3} Z`;
}

function useContador(destino: number, ms = 900): number {
  const [v, setV] = useState(0);
  const raf = useRef<number | undefined>(undefined);
  useEffect(() => {
    const reducido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducido) {
      const id = requestAnimationFrame(() => setV(destino));
      return () => cancelAnimationFrame(id);
    }
    const t0 = performance.now();
    const paso = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(destino * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf.current = requestAnimationFrame(paso);
    };
    raf.current = requestAnimationFrame(paso);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [destino, ms]);
  return v;
}

function Sparkline({ historial, color, ariaLabel }: { historial: { score: number }[]; color: string; ariaLabel: string }) {
  if (!historial || historial.length < 3) return null;
  const W = 220;
  const H = 38;
  const n = historial.length;
  const xs = (i: number) => (i / (n - 1)) * (W - 8) + 4;
  const min = Math.max(0, Math.min(...historial.map((h) => h.score)) - 6);
  const max = Math.min(100, Math.max(...historial.map((h) => h.score)) + 6);
  const ys = (s: number) => H - 4 - ((s - min) / Math.max(1, max - min)) * (H - 8);
  const d = historial.map((h, i) => `${i === 0 ? "M" : "L"} ${xs(i).toFixed(1)} ${ys(h.score).toFixed(1)}`).join(" ");
  const ult = historial[n - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto mt-3 block" role="img" aria-label={ariaLabel}>
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={xs(n - 1)} cy={ys(ult.score)} r="3" fill={color} />
    </svg>
  );
}

export function RiskGauge({
  score,
  nivel,
  color,
  delta1d,
  historial,
  componentes,
  etiquetas,
  faltantes,
  metodo,
  aviso,
  ultima,
  fechaDatos,
  labels,
}: {
  score: number;
  nivel: string;
  color: string;
  delta1d: number;
  historial: { fecha: string; score: number }[];
  componentes: Record<string, { score: number; detalle: string } | null>;
  etiquetas: Record<string, string>;
  faltantes: string[];
  metodo: string;
  aviso: string;
  ultima: string;
  fechaDatos: string;
  labels: {
    titulo: string;
    experimental: string;
    vsAyer: string;
    ultimosDias: string;
    ocultarDetalle: string;
    porQue: string;
    sinDatos: string;
    ultimaActualizacion: string;
    datosAlCierre: string;
    historial: string;
    ariaScore: string;
  };
}) {
  const [abierto, setAbierto] = useState(false);
  const valor = useContador(score);
  const angulo = -90 + score * 1.8;
  const comps = Object.entries(componentes).filter(([, v]) => v);

  return (
    <div className="p-6">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-text">{labels.titulo}</p>
        <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-text-muted">
          {labels.experimental}
        </span>
      </div>

      <svg viewBox="0 0 220 124" className="mx-auto mt-2 w-full max-w-[260px]" role="img" aria-label={labels.ariaScore}>
        {NIVELES.map((b, i) => (
          <path key={b.nombre} d={arco(i / 5, (i + 1) / 5)} fill={b.color} opacity="0.92" stroke="var(--surface)" strokeWidth="2" />
        ))}
        <g style={{ transform: `rotate(${angulo}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: "transform 0.9s cubic-bezier(0.16, 1, 0.3, 1)" }}>
          <line x1={CX} y1={CY} x2={CX} y2={CY - (R - 4)} stroke="var(--text)" strokeWidth="3" strokeLinecap="round" />
        </g>
        <circle cx={CX} cy={CY} r="11" fill={color} opacity="0.28" />
        <circle cx={CX} cy={CY} r="7" fill="var(--text)" />
        <circle cx={CX} cy={CY} r="2.6" fill="var(--surface)" />
      </svg>

      <div className="flex flex-col items-center gap-0.5">
        <span className="font-data text-4xl font-semibold" style={{ color }}>{valor}</span>
        <span className="text-sm font-medium uppercase tracking-wide" style={{ color }}>{nivel}</span>
        <span className={`text-xs ${delta1d > 0 ? "text-data-down" : delta1d < 0 ? "text-data-up" : "text-text-muted"}`}>
          {delta1d > 0 ? "▲" : delta1d < 0 ? "▼" : "•"} {delta1d > 0 ? "+" : ""}{delta1d} {labels.vsAyer}
        </span>
      </div>

      <Sparkline historial={historial} color={color} ariaLabel={labels.historial} />
      <p className="mt-1 text-center text-[11px] text-text-muted">
        {labels.ultimosDias}
      </p>

      <div className="mt-3 flex justify-center">
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          aria-expanded={abierto}
          className="rounded-md border border-border px-3 py-1 text-xs text-text hover:bg-surface-2"
        >
          {abierto ? labels.ocultarDetalle : labels.porQue}
        </button>
      </div>

      {abierto && (
        <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
          {comps.map(([k, v]) => {
            if (!v) return null;
            return (
              <div key={k} className="flex items-center gap-3 text-xs" title={v.detalle}>
                <span className="w-36 shrink-0 text-text-muted">{etiquetas[k] ?? k}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${v.score}%`, background: NIVELES[Math.min(4, Math.floor(v.score / 20.0001))].color }}
                  />
                </span>
                <span className="w-6 shrink-0 text-right font-data text-text">{v.score}</span>
              </div>
            );
          })}
          {faltantes.length > 0 && (
            <p className="text-xs text-text-muted">
              {labels.sinDatos}
            </p>
          )}
          <p className="text-xs text-text-muted">{metodo}</p>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-0.5 border-t border-border pt-3 text-[11px] text-text-muted">
        <span>{labels.ultimaActualizacion} {ultima}</span>
        <span>{labels.datosAlCierre} {fechaDatos}</span>
      </div>
      <p className="mt-2 text-[11px] text-text-muted">{aviso}</p>
    </div>
  );
}
