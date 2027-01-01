"use client";

import { useEffect, useState } from "react";
import { CycleSummary, type Summary } from "@/components/aqr/cycle-summary";

type Session = {
  id: number;
  estado: "EN_CURSO" | "COMPLETADO" | "SALTADO_PRESUPUESTO" | "ERROR";
  etapa_actual: string | null;
  notas: string | null;
  started_at: string;
  finished_at: string | null;
  abandonada: boolean;
};

const STEPS = ["DISCOVER", "HYPOTHESIZE", "DESIGN", "DEVELOP", "EXPERIMENT", "VALIDATE", "DECIDE", "LEARN"];
const POLL_MS = 3000;
const PENDING_POLL_MS = 15000;

const duration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Shows the step the engine has recorded for the latest cycle. It reads the
 *  server, so it keeps working if the phone sleeps or the page is reloaded,
 *  and it also shows cycles started by the schedule. */
export function CycleProgress({ secret, starting, onBusyChange }: { secret: string; starting: boolean; onBusyChange: (busy: boolean) => void }) {
  const [session, setSession] = useState<Session | null>(null);
  const [now, setNow] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const active = session?.estado === "EN_CURSO" && !session.abandonada;
  // A slow backtest keeps computing after its cycle ends; check on it less often.
  const pollMs = starting || active ? POLL_MS : summary?.computoPendiente ? PENDING_POLL_MS : null;

  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const res = await fetch("/api/aqr/control?ultimaSesion=1", { headers: { "x-admin-secret": secret }, cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        if (!alive) return;
        setSession(json.sesion ?? null);
        setSummary(json.resumen ?? null);
        setBalance(json.saldoRestanteUsd ?? null);
        setNow(Date.now());
      } catch {
        // Offline or asleep: the next tick tries again.
      }
    }
    poll();
    const timer = pollMs ? setInterval(poll, pollMs) : null;
    document.addEventListener("visibilitychange", poll);
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [secret, pollMs]);

  useEffect(() => onBusyChange(active), [active, onBusyChange]);

  if (starting && !active) return <p className="mt-4 text-sm text-text">Starting the cycle…</p>;
  if (!session) return null;

  const done = session.estado === "COMPLETADO";
  const stopped = session.estado === "ERROR" || session.abandonada;
  const index = STEPS.indexOf(session.etapa_actual ?? "");
  const started = new Date(session.started_at);
  const elapsed = (session.finished_at ? new Date(session.finished_at).getTime() : now) - started.getTime();
  const time = started.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  return (
    <div className="mt-4 rounded-lg border border-border bg-surface p-4">
      <p aria-live="polite" className={done ? "text-xs text-text-muted" : "text-sm font-medium text-text"}>
        {active
          ? `Cycle #${session.id} is running · ${duration(elapsed)}`
          : done
            ? `Last cycle #${session.id} finished · started ${time} · took ${duration(elapsed)}`
            : session.estado === "SALTADO_PRESUPUESTO"
              ? `Last cycle #${session.id} was skipped: budget limit`
              : `Last cycle #${session.id} did not finish · started ${time}`}
      </p>
      {balance !== null && (
        <p className={`mt-2 flex items-baseline justify-between gap-3 rounded-md border px-3 py-2 text-sm ${balance < 0.5 ? "border-gold text-gold" : "border-border text-text"}`}>
          <span>DeepSeek balance left</span>
          <span className="font-data text-lg font-semibold">${balance.toFixed(2)}</span>
        </p>
      )}
      {balance !== null && balance < 0.5 && (
        <p className="mt-1 text-xs text-gold">Low balance. Cycles stop at $0.01; recharge at platform.deepseek.com.</p>
      )}
      {done && summary && <CycleSummary data={summary} />}
      {/* The steps matter while it runs or when it stopped; afterwards the result does. */}
      {!done && <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((step, i) => {
          const passed = done || (index > -1 && i < index);
          const current = !done && i === index;
          const tone = current ? (stopped ? "border-data-down text-data-down" : "border-primary text-text") : passed ? "border-border text-data-up" : "border-border text-text-muted";
          return (
            <li key={step} aria-current={current && active ? "step" : undefined} className={`flex items-center gap-2 rounded-md border px-2 py-1.5 font-mono text-[11px] ${tone}`}>
              <span aria-hidden="true" className={current && active ? "animate-pulse" : ""}>{passed ? "✓" : current ? (stopped ? "✕" : "●") : "○"}</span>
              {step}
            </li>
          );
        })}
      </ol>}
      {stopped && session.notas && <p className="mt-2 text-xs text-text-muted">{session.notas}</p>}
    </div>
  );
}
