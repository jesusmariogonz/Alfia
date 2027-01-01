"use client";

/* AQR Control Center — /research/control. Mirrors the secret-gated
   control panel in jesus-site (app/pulso-mercado/aqr/control/page.js)
   against the same Alfia backend (/api/aqr/control, /api/aqr/ciclo),
   but in English and restyled to match the research section. The
   admin secret (AQR_CONTROL_SECRET) is only ever kept in
   sessionStorage, never hardcoded. */

import { RecheckValidated } from "@/components/aqr/recheck-validated";
import { CycleProgress } from "@/components/aqr/cycle-progress";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

const SECRET_STORAGE = "aqr_control_secret";
const usd = (n: number | null | undefined) => `$${Number(n || 0).toFixed(2)}`;

type ComputeJob = {
  id: number;
  tipo: string;
  proveedor: string;
  estado: string;
  duracion_ms: number | null;
  costo_usd: number | null;
  created_at: string;
};

type ControlData = {
  config: {
    pausado: boolean;
    limite_experimentos_mes: number | null;
    limite_ciclo_minutos: number;
  };
  consumoMes: number;
  sesionesPorEstado: {
    COMPLETADO: number;
    EN_CURSO: number;
    SALTADO_PRESUPUESTO: number;
    ERROR: number;
  };
  jobsRecientes: ComputeJob[];
  saldoRealDeepSeek: { saldoUsd: number; disponible: boolean } | null;
  proveedoresComputo: { nombre: string; disponible: boolean }[];
  proveedoresLlm: { nombre: string; disponible: boolean }[];
  proveedorLlmActivo: string;
};

type CycleResult = {
  ok?: boolean;
  saltado?: boolean;
  cortado?: boolean;
  razon?: string;
  error?: string;
  etapas?: Record<
    string,
    {
      ok?: boolean;
      razon?: string;
      error?: string;
      simulado?: boolean;
      real?: boolean;
      fuenteDescubrimiento?: string;
      arxivError?: string;
      viable?: boolean;
      hipotesis?: { codigo: string; nombre: string };
      experimento?: { id: number };
      decision?: { siguiente_paso: string };
      advertencia?: string;
    }
  >;
};

type Verdict = {
  ok?: boolean;
  error?: string;
  viable?: boolean;
  razon?: string;
  hipotesis?: { codigo: string; nombre: string };
};

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
        ok
          ? "border-data-up/40 bg-data-up/10 text-data-up"
          : "border-border bg-surface-2 text-text-muted"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-data-up" : "bg-text-muted"}`} />
      {label}
    </span>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-4 py-3">
      <div className="text-xs uppercase tracking-wide text-text-muted">{label}</div>
      <div className="mt-1 font-display text-xl font-semibold text-text">{value}</div>
    </div>
  );
}

export default function AqrControlPage() {
  const [secret, setSecret] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [data, setData] = useState<ControlData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [runningCycle, setRunningCycle] = useState(false);
  const [cycleResult, setCycleResult] = useState<CycleResult | null>(null);
  const [cycleBusy, setCycleBusy] = useState(false);

  const [hypothesis, setHypothesis] = useState({ texto: "", url: "" });
  const [evaluating, setEvaluating] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);

  useEffect(() => {
    const stored = sessionStorage.getItem(SECRET_STORAGE);
    if (stored) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from sessionStorage on mount
      setSecret(stored);
      setUnlocked(true);
    }
  }, []);

  const load = useCallback(async (s: string) => {
    setError(null);
    try {
      const res = await fetch("/api/aqr/control", { headers: { "x-admin-secret": s } });
      if (res.status === 401) {
        setError("Incorrect key.");
        sessionStorage.removeItem(SECRET_STORAGE);
        setUnlocked(false);
        return;
      }
      setData(await res.json());
    } catch {
      setError("Could not load AQR status.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetches external status on unlock
    if (unlocked) load(secret);
  }, [unlocked, secret, load]);

  async function update(partial: Record<string, unknown>) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/aqr/control", {
        method: "POST",
        headers: { "x-admin-secret": secret, "Content-Type": "application/json" },
        body: JSON.stringify(partial),
      });
      if (!res.ok) throw new Error();
      await load(secret);
    } catch {
      setError("Could not save the change.");
    } finally {
      setSaving(false);
    }
  }

  async function runCycle() {
    setRunningCycle(true);
    setCycleResult(null);
    setError(null);
    try {
      const res = await fetch("/api/aqr/ciclo", {
        method: "POST",
        headers: { "x-admin-secret": secret },
      });
      const json = await res.json().catch(() => null);
      setCycleResult(json || { ok: false, error: `The API responded ${res.status}.` });
      await load(secret);
    } catch {
      // The request was cut off (phone asleep, network change). The server
      // keeps going, and CycleProgress shows where it is.
      setCycleResult({ ok: false, cortado: true });
    } finally {
      setRunningCycle(false);
    }
  }

  async function submitHypothesis(e: React.FormEvent) {
    e.preventDefault();
    setEvaluating(true);
    setVerdict(null);
    try {
      const res = await fetch("/api/aqr/control", {
        method: "POST",
        headers: { "x-admin-secret": secret, "Content-Type": "application/json" },
        body: JSON.stringify({ buzon: hypothesis }),
      });
      const json = await res.json().catch(() => null);
      setVerdict(json || { ok: false, error: `The API responded ${res.status}.` });
      if (json?.ok) setHypothesis({ texto: "", url: "" });
    } catch (err) {
      setVerdict({ ok: false, error: err instanceof Error ? err.message : "Could not submit." });
    } finally {
      setEvaluating(false);
    }
  }

  if (!unlocked) {
    return (
      <div className="mx-auto max-w-sm py-16">
        <h1 className="font-display text-2xl font-semibold text-text">AQR Control Center</h1>
        <p className="mt-2 text-sm text-text-muted">Enter the control key to continue.</p>
        <form
          className="mt-6 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.setItem(SECRET_STORAGE, secret);
            setUnlocked(true);
          }}
        >
          <input
            type="password"
            placeholder="AQR control key"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            autoFocus
            className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-bg hover:opacity-90"
          >
            Enter
          </button>
        </form>
        {error && <p className="mt-3 text-sm text-data-down">{error}</p>}
      </div>
    );
  }

  const c = data?.config;
  const consumo = data?.consumoMes || 0;
  const balance = data?.saldoRealDeepSeek;

  return (
    <div>
      <span className="text-xs font-medium uppercase tracking-wide text-text-muted">
        <Link href="/research/technical" className="hover:underline">
          Technical
        </Link>{" "}
        · AQR Control Center
      </span>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Control Center</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Pause or resume autonomous research and set its limits from here. This panel never
        executes code or touches real money.
      </p>

      {error && <p className="mt-3 text-sm text-data-down">{error}</p>}
      {!data && !error && <p className="mt-6 text-sm text-text-muted">Loading…</p>}

      {data && c && (
        <div className="mt-6 flex flex-col gap-10">
          <section>
            <h2 className="font-display text-lg font-semibold text-text">Engine status</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-border bg-surface-2 px-4 py-3">
                <div className="text-xs uppercase tracking-wide text-text-muted">Autonomous research</div>
                <div className="mt-1 flex items-center gap-2">
                  <StatusPill ok={!c.pausado} label={c.pausado ? "PAUSED" : "ACTIVE"} />
                </div>
                <button
                  disabled={saving}
                  onClick={() => {
                    const message = c.pausado
                      ? "Resume autonomous research? Scheduled cycles will run again and spend AI and compute budget."
                      : "Pause autonomous research? No new cycles will run until you resume.";
                    if (window.confirm(message)) update({ pausado: !c.pausado });
                  }}
                  className="mt-2 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text hover:bg-surface disabled:opacity-50"
                >
                  {c.pausado ? "Resume" : "Pause"}
                </button>
              </div>
              <StatCard label="Spend this month" value={usd(consumo)} />
              <StatCard
                label="DeepSeek real balance"
                value={balance ? `${usd(balance.saldoUsd)}${!balance.disponible ? " (unavailable)" : ""}` : "N/A"}
              />
              <StatCard
                label="Sessions (done/running/skipped/error)"
                value={`${data.sesionesPorEstado.COMPLETADO}/${data.sesionesPorEstado.EN_CURSO}/${data.sesionesPorEstado.SALTADO_PRESUPUESTO}/${data.sesionesPorEstado.ERROR}`}
              />
            </div>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-text">Compute provider</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {(data.proveedoresComputo || []).map((p) => (
                <span
                  key={p.nombre}
                  className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text"
                >
                  {p.nombre}
                  {p.nombre === "mock" ? (
                    <span className="text-xs font-medium text-gold">SIMULATED</span>
                  ) : p.disponible ? (
                    <span className="text-xs font-medium text-data-up">LIVE</span>
                  ) : (
                    <span className="text-xs font-medium text-text-muted">PENDING INFRA</span>
                  )}
                </span>
              ))}
            </div>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-text">Reasoning (LLM) provider</h2>
            <p className="mt-1 max-w-2xl text-sm text-text-muted">
              HYPOTHESIZE, DESIGN and DECIDE use the provider below. DISCOVER always stays on Claude.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(data.proveedoresLlm || []).map((p) => (
                <span
                  key={p.nombre}
                  className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text"
                >
                  {p.nombre}
                  {p.disponible ? (
                    <span className="text-xs font-medium text-data-up">
                      AVAILABLE{p.nombre === (data.proveedorLlmActivo || "anthropic") ? " · active" : ""}
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-text-muted">PENDING</span>
                  )}
                </span>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-surface-2 p-5">
            <h2 className="font-display text-lg font-semibold text-text">Run a research cycle</h2>
            <p className="mt-1 max-w-2xl text-sm text-text-muted">
              Runs DISCOVER → HYPOTHESIZE → DESIGN → EXPERIMENT → DECIDE once, right now.
            </p>
            <button
              disabled={runningCycle || cycleBusy || c.pausado}
              onClick={() => {
                if (window.confirm("Run one research cycle now? It spends AI and compute budget and adds to the research record.")) runCycle();
              }}
              className="mt-4 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-bg hover:opacity-90 disabled:opacity-50"
            >
              {runningCycle || cycleBusy ? "Running…" : "Run research cycle"}
            </button>
            {c.pausado && (
              <p className="mt-2 text-sm text-gold">Resume autonomous research above before running a cycle.</p>
            )}
            <CycleProgress secret={secret} starting={runningCycle} onBusyChange={setCycleBusy} />

            {cycleResult && (
              <div className="mt-4 rounded-lg border border-border bg-surface p-4">
                {cycleResult.saltado && <p className="text-sm text-gold">Cycle skipped: {cycleResult.razon}</p>}
                {cycleResult.cortado && (
                  <p className="text-sm text-gold">
                    {cycleBusy
                      ? "The connection dropped. The cycle continues on the server; the steps above show its progress."
                      : "The connection dropped during the cycle. The status above is what the server recorded."}
                  </p>
                )}
                {cycleResult.error && !cycleResult.saltado && (
                  <p className="text-sm text-data-down">Error: {cycleResult.error}</p>
                )}
                {cycleResult.etapas && (
                  <ul className="mt-1 flex flex-col gap-2">
                    {Object.entries(cycleResult.etapas).map(([stage, r]) => (
                      <li key={stage} className="flex flex-wrap items-center gap-2 text-sm text-text">
                        <span className="rounded-md bg-surface-2 px-2 py-0.5 font-mono text-xs font-semibold text-text">
                          {stage.toUpperCase()}
                        </span>
                        {r.ok === false ? (
                          <span className="text-text-muted">did not run — {r.razon || r.error || "no detail"}</span>
                        ) : (
                          <>
                            {r.simulado && <span className="text-xs font-medium text-gold">SIMULATED</span>}
                            {r.real && !r.simulado && <span className="text-xs font-medium text-data-up">LIVE</span>}
                            {r.fuenteDescubrimiento && (
                              <span className="text-text-muted">
                                source: {r.fuenteDescubrimiento}
                                {r.arxivError ? `, arXiv failed: ${r.arxivError}` : ""}
                              </span>
                            )}
                            {r.viable === false && (
                              <span className="text-data-down">hypothesis discarded — {r.razon}</span>
                            )}
                            {r.hipotesis && (
                              <span className="text-text-muted">
                                {r.hipotesis.codigo}: {r.hipotesis.nombre}
                              </span>
                            )}
                            {r.experimento && <span className="text-text-muted">experiment #{r.experimento.id}</span>}
                            {r.decision && <span className="text-text-muted">{r.decision.siguiente_paso}</span>}
                            {r.advertencia && <em className="text-gold">({r.advertencia})</em>}
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          <RecheckValidated secret={secret} />

          <section className="rounded-xl border border-border bg-surface-2 p-5">
            <h2 className="font-display text-lg font-semibold text-text">Submit a hypothesis</h2>
            <p className="mt-1 max-w-2xl text-sm text-text-muted">
              Paste the text of a post. If it carries a testable rule, it is saved as a hypothesis and the
              next cycle runs it. The text is never published.
            </p>
            <form onSubmit={submitHypothesis} className="mt-4 flex flex-col gap-3">
              <textarea
                rows={6}
                placeholder="Post text"
                value={hypothesis.texto}
                onChange={(e) => setHypothesis({ ...hypothesis, texto: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary"
              />
              <input
                type="url"
                placeholder="Link (optional)"
                value={hypothesis.url}
                onChange={(e) => setHypothesis({ ...hypothesis, url: e.target.value })}
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={evaluating || !hypothesis.texto.trim()}
                className="self-start rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-bg hover:opacity-90 disabled:opacity-50"
              >
                {evaluating ? "Evaluating…" : "Evaluate"}
              </button>
            </form>
            {verdict && (
              <div className="mt-4 rounded-lg border border-border bg-surface p-4 text-sm">
                {!verdict.ok && <p className="text-data-down">Error: {verdict.error}</p>}
                {verdict.ok && verdict.viable && (
                  <p className="text-data-up">
                    Registered: <strong>{verdict.hipotesis?.codigo}</strong> — {verdict.hipotesis?.nombre}
                  </p>
                )}
                {verdict.ok && !verdict.viable && <p className="text-gold">Not testable: {verdict.razon}</p>}
              </div>
            )}
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-text">Limits</h2>
            <div className="mt-3 grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm text-text-muted">
                Max experiments / month
                <input
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={c.limite_experimentos_mes ?? ""}
                  placeholder="No limit"
                  onBlur={(e) => {
                    const v = e.target.value.trim() === "" ? null : Number(e.target.value);
                    if (v !== (c.limite_experimentos_mes ?? null)) update({ limite_experimentos_mes: v });
                  }}
                  className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-text-muted">
                Max cycle duration (minutes)
                <input
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={c.limite_ciclo_minutos}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (v !== c.limite_ciclo_minutos) update({ limite_ciclo_minutos: v });
                  }}
                  className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none focus:border-primary"
                />
              </label>
            </div>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-text">Recent compute jobs</h2>
            <div className="mt-3 overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-2 text-xs uppercase tracking-wide text-text-muted">
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Provider</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Duration</th>
                    <th className="px-3 py-2">Cost</th>
                    <th className="px-3 py-2">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.jobsRecientes.map((j) => (
                    <tr key={j.id} className="text-text">
                      <td className="px-3 py-2">{j.tipo}</td>
                      <td className="px-3 py-2">{j.proveedor}</td>
                      <td className="px-3 py-2">{j.estado}</td>
                      <td className="px-3 py-2">{j.duracion_ms ? `${Math.round(j.duracion_ms / 1000)}s` : "—"}</td>
                      <td className="px-3 py-2">{usd(j.costo_usd)}</td>
                      <td className="px-3 py-2">{new Date(j.created_at).toLocaleString("en-US")}</td>
                    </tr>
                  ))}
                  {data.jobsRecientes.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-3 text-text-muted">
                        No compute job has run yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
