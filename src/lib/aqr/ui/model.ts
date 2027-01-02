/* Pure presentation model for AQR: turns the raw rows of the engine into what
   the interface shows. It never decides or changes a verdict; verdicts come
   from the engine and are only read here. */

export type Metrics = {
  cagr?: number;
  vol_anualizada?: number;
  sharpe_sin_ajustar?: number;
  max_drawdown?: number;
  n_dias?: number;
  n_dias_eval?: number;
  dsr?: number;
  dsr_v2?: number;
  placebo_p_valor?: number;
  walkforward_bloques?: { bloque: number; n_dias: number; sharpe: number | null }[];
  n_pruebas_usado_dsr?: number;
  /** Added by the UI for runs without `dsr_v2`: the engine's approximate correction. */
  dsr_aprox?: number;
  signo_observado?: "positiva" | "negativa";
  direccion_esperada?: "positiva" | "negativa";
  n_trades?: number;
  profit_factor?: number | null;
  comparacion_requerida?: boolean;
  comparacion?: { dm_p_valor?: number; menor_error?: string; error?: string } | null;
  periodos_por_anio?: number;
  referencia?: {
    sharpe?: number;
    cagr?: number;
    vol_anualizada?: number;
    max_drawdown?: number;
    beta?: number;
    alfa_anualizada?: number;
    exceso_sharpe?: number;
    ratio_informacion?: number;
    n_activos?: number;
  } | null;
  misma_exposicion?: { sharpe?: number; cagr?: number; exceso_sharpe?: number; exceso_cagr?: number; exposicion_bruta_media?: number } | null;
  sensibilidad_costos?: { costo: number; sharpe: number; cagr: number; vol_anualizada: number; max_drawdown: number }[];
  prueba_futuro?: { veredicto?: string; razon?: string } | null;
};

export type HypothesisRow = {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  fundamento: string | null;
  universo: string | null;
  horizonte: string | null;
  metrica_exito: string | null;
  riesgos: string | null;
  estado: string;
  created_at: string;
  updated_at: string;
  source_id: number | null;
  parent_id: number | null;
  version: number;
  cambio: string | null;
};

export type ExperimentRow = {
  id: number;
  hypothesis_id: number;
  config: Record<string, unknown> | null;
  estado: string;
  created_at: string;
  desarrollo_ok: boolean | null;
  intentos_develop_fallidos: number;
};

export type ResultRow = {
  id: number;
  experiment_id: number;
  metricas: Metrics | null;
  veredicto: string | null;
  clasificacion: string | null;
  clasificacion_razon: string | null;
  proveedor: string;
  created_at: string;
  tiene_series: boolean;
};

export type PolicyRow = {
  id: number;
  backtest_result_id: number;
  hypothesis_id: number | null;
  perfil: "DISCOVERY" | "VALIDATION" | "DEPLOYMENT";
  policy_version: string;
  estado: "PASS" | "CONDITIONAL" | "FAIL" | "INSUFFICIENT_DATA";
  parametros: Record<string, number>;
  explicacion: string;
  recomendacion: string;
  created_at: string;
};

export type Status = "pending" | "running" | "completed" | "validated" | "rejected" | "mixed" | "inconclusive" | "failed";

export const STATUS_LABEL: Record<Status, string> = {
  pending: "Pending",
  running: "Running",
  completed: "Completed",
  validated: "Validated",
  rejected: "Rejected",
  mixed: "Mixed",
  inconclusive: "Inconclusive",
  failed: "Failed",
};

export const STATUS_HELP: Record<Status, string> = {
  pending: "Registered and waiting for the engine. No verdict yet.",
  running: "A backtest is being computed right now.",
  completed: "The backtest finished and is waiting to be classified.",
  validated: "Passed every decisive criterion of the evaluation profile shown next to it.",
  rejected: "Measured with real data and did not hold up: wrong direction, or it failed both the overfitting test and the placebo test.",
  mixed: "Some criteria passed and others did not. Not a validated edge.",
  inconclusive: "There is not enough evidence to decide either way.",
  failed: "The last attempt failed for a technical reason, so there is no result. This says nothing about the idea.",
};

export type StageKey = "hypothesis" | "experiment" | "backtest" | "validation" | "decision";
export type StageState = "done" | "running" | "pending" | "failed" | "validated" | "rejected" | "mixed";
export type Stage = { key: StageKey; label: string; state: StageState; detail: string };

export type Flag = { key: string; label: string; detail: string };

export type Family =
  | "Seasonality"
  | "Mean reversion"
  | "Momentum & trend"
  | "Volatility"
  | "Carry, value & dividends"
  | "Macro & regimes"
  | "Other";

/** Why a run ended without a result, keyed as engine/memoria classifies it. */
export const FAILURE_LABEL: Record<string, string> = {
  datos_no_disponibles: "data not available",
  serie_vacia_o_corta: "empty or short series",
  comparacion: "comparison",
  codigo_rechazado: "code rejected",
  salida_invalida: "invalid output",
  codigo_ejecucion: "code execution",
  tiempo_o_computo: "timeout or compute",
  otra: "other",
};

export const FAMILY_LABEL: Record<string, Family> = {
  estacionalidad: "Seasonality",
  "reversión": "Mean reversion",
  "momentum y tendencia": "Momentum & trend",
  volatilidad: "Volatility",
  "carry, valor y dividendos": "Carry, value & dividends",
  "macro y regímenes": "Macro & regimes",
  otra: "Other",
};

export type Research = {
  id: number;
  code: string;
  name: string;
  description: string;
  family: Family;
  status: Status;
  /** Highest maturity profile the current result passed, if any. */
  passedProfile: "DISCOVERY" | "VALIDATION" | "DEPLOYMENT" | null;
  createdAt: string;
  updatedAt: string;
  horizon: string | null;
  universe: string[];
  universeText: string | null;
  experiments: number;
  runs: number;
  /** Latest backtest on real data that produced metrics. */
  resultId: number | null;
  resultDate: string | null;
  experimentId: number | null;
  metrics: Metrics | null;
  hasSeries: boolean;
  simulatedOnly: boolean;
  reason: string | null;
  flags: Flag[];
  stages: Stage[];
  version: number;
  parentId: number | null;
};

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Corrected deflated Sharpe. The original `dsr` was fed an annualized Sharpe
 *  and saturated at 1 (see POLICY_VERSION in policyEngine.js), so it is never
 *  used as evidence here. */
export function dsrOf(m: Metrics | null | undefined): number | null {
  if (!m) return null;
  if (isNum(m.dsr_v2)) return m.dsr_v2;
  return isNum(m.dsr_aprox) ? m.dsr_aprox : null;
}

/** The corrected value as shown: "≈" marks an approximation for older runs. */
export function dsrText(m: Metrics | null | undefined): string {
  const value = dsrOf(m);
  if (value === null) return "—";
  return `${isNum(m?.dsr_v2) ? "" : "≈"}${value.toFixed(2)}`;
}

/** True when the recorded figure cleared the threshold and the corrected one does not. */
export function dsrWasOverstated(m: Metrics | null | undefined, threshold = 0.8): boolean {
  const corrected = dsrOf(m);
  return corrected !== null && isNum(m?.dsr) && m.dsr >= threshold && corrected < threshold;
}

export function walkForwardConsistency(m: Metrics | null | undefined): { same: number; total: number } | null {
  const valid = (m?.walkforward_bloques ?? []).filter((b) => isNum(b.sharpe));
  if (!valid.length) return null;
  const positive = (m?.direccion_esperada ?? "positiva") !== "negativa";
  return { same: valid.filter((b) => (positive ? b.sharpe! > 0 : b.sharpe! < 0)).length, total: valid.length };
}

/** Warning signs of overfitting, by fixed rules on stored measurements. The
 *  thresholds are the DISCOVERY ones; none of this changes a verdict. */
export function overfitFlags(m: Metrics | null | undefined): Flag[] {
  if (!m) return [];
  const flags: Flag[] = [];
  const dsr = dsrOf(m);
  if (dsrWasOverstated(m)) {
    flags.push({
      key: "olddsr",
      label: "Deflated Sharpe was overstated",
      detail: `Recorded ${m.dsr!.toFixed(2)} with the old method; corrected ${dsrText(m)}, below 0.80.`,
    });
  } else if (isNum(m.sharpe_sin_ajustar) && m.sharpe_sin_ajustar > 0.5 && dsr !== null && dsr < 0.8) {
    flags.push({
      key: "dsr",
      label: "Sharpe does not survive deflation",
      detail: `Sharpe ${m.sharpe_sin_ajustar.toFixed(2)} but deflated Sharpe probability ${dsr.toFixed(2)}, below 0.80.`,
    });
  }
  if (isNum(m.placebo_p_valor) && m.placebo_p_valor > 0.2) {
    flags.push({
      key: "placebo",
      label: "Timing is not better than chance",
      detail: `Placebo p-value ${m.placebo_p_valor.toFixed(2)}, above 0.20.`,
    });
  }
  const wf = walkForwardConsistency(m);
  if (wf && wf.same / wf.total < 0.5) {
    flags.push({
      key: "walkforward",
      label: "Unstable across periods",
      detail: `Only ${wf.same} of ${wf.total} walk-forward blocks went in the expected direction.`,
    });
  }
  if (m.prueba_futuro?.veredicto === "mira_al_futuro") {
    flags.push({ key: "lookahead", label: "Look-ahead detected", detail: "Past positions changed when future data changed." });
  }
  return flags;
}

const PROFILE_RANK = { DISCOVERY: 1, VALIDATION: 2, DEPLOYMENT: 3 } as const;

function statusOf(h: HypothesisRow, exp: ExperimentRow | undefined, latestRun: ResultRow | undefined): Status {
  if (h.estado === "VALIDATED") return "validated";
  if (h.estado === "REJECTED") return "rejected";
  if (h.estado === "MIXED") return "mixed";
  if (h.estado === "INCONCLUSIVE") return "inconclusive";
  if (exp?.estado === "CORRIENDO") return "running";
  const runFailed = latestRun && latestRun.proveedor !== "mock" && !hasMetrics(latestRun);
  if (exp && (exp.estado === "ERROR" || exp.desarrollo_ok === false || runFailed)) return "failed";
  if (latestRun && latestRun.proveedor !== "mock" && hasMetrics(latestRun) && latestRun.experiment_id === exp?.id && !latestRun.clasificacion) {
    return "completed";
  }
  return "pending";
}

export function hasMetrics(r: ResultRow | undefined | null): boolean {
  return Boolean(r?.metricas && (isNum(r.metricas.sharpe_sin_ajustar) || isNum(r.metricas.dsr) || isNum(r.metricas.cagr)));
}

const DECIDED: Status[] = ["validated", "rejected", "mixed", "inconclusive"];

export function stagesOf(status: Status, experiments: number, hasRealResult: boolean): Stage[] {
  const decided = DECIDED.includes(status);
  const tone: StageState =
    status === "validated" ? "validated" : status === "rejected" ? "rejected" : status === "mixed" || status === "inconclusive" ? "mixed" : "pending";

  const experiment: StageState = experiments > 0 ? "done" : "pending";
  let backtest: StageState = "pending";
  if (status === "running") backtest = "running";
  else if (status === "failed") backtest = "failed";
  else if (status === "completed" || (decided && hasRealResult)) backtest = "done";

  const validation: StageState = decided && hasRealResult ? "done" : "pending";

  return [
    { key: "hypothesis", label: "Hypothesis", state: "done", detail: "Stated and registered before any test." },
    {
      key: "experiment",
      label: "Experiment",
      state: experiment,
      detail: experiments > 0 ? "Universe, period and costs fixed." : "Not designed yet.",
    },
    {
      key: "backtest",
      label: "Backtest",
      state: backtest,
      detail:
        backtest === "done" ? "Simulated on historical data."
        : backtest === "running" ? "Computing now."
        : backtest === "failed" ? "Technical failure, no result."
        : hasRealResult ? "Queued again; earlier runs exist." : "Not run yet.",
    },
    {
      key: "validation",
      label: "Validation",
      state: validation,
      detail: validation === "done" ? "Checked against fixed thresholds." : "Waiting for a backtest.",
    },
    {
      key: "decision",
      label: "Decision",
      state: decided ? tone : "pending",
      detail: decided ? STATUS_LABEL[status] : "No verdict yet.",
    },
  ];
}

export function buildResearch(
  h: HypothesisRow,
  experiments: ExperimentRow[],
  results: ResultRow[],
  evaluations: PolicyRow[],
  family: Family,
): Research {
  // Rows arrive newest first.
  const exp = experiments[0];
  const ids = new Set(experiments.map((e) => e.id));
  const runs = results.filter((r) => ids.has(r.experiment_id));
  const latestRun = runs[0];
  const real = runs.find((r) => r.proveedor !== "mock" && hasMetrics(r));
  const realExperiment = real ? experiments.find((e) => e.id === real.experiment_id) : undefined;
  const shownExperiment = realExperiment ?? exp;
  const status = statusOf(h, exp, latestRun);

  const passed = evaluations
    .filter((e) => e.backtest_result_id === real?.id)
    // Only the latest evaluation of each profile counts.
    .filter((e, i, all) => all.findIndex((x) => x.perfil === e.perfil) === i)
    .filter((e) => e.estado === "PASS")
    .sort((a, b) => PROFILE_RANK[b.perfil] - PROFILE_RANK[a.perfil]);

  const universo = shownExperiment?.config?.universo;
  const direccion = shownExperiment?.config?.direccion_esperada;
  const metrics = real?.metricas
    ? { ...real.metricas, direccion_esperada: (real.metricas.direccion_esperada ?? direccion) as Metrics["direccion_esperada"] }
    : null;

  return {
    id: h.id,
    code: h.codigo,
    name: h.nombre,
    description: h.descripcion,
    family,
    status,
    passedProfile: passed[0]?.perfil ?? null,
    createdAt: h.created_at,
    updatedAt: real && real.created_at > h.updated_at ? real.created_at : h.updated_at,
    horizon: h.horizonte,
    universe: Array.isArray(universo) ? (universo as string[]) : [],
    universeText: h.universo,
    experiments: experiments.length,
    runs: runs.length,
    resultId: real?.id ?? null,
    resultDate: real?.created_at ?? null,
    experimentId: shownExperiment?.id ?? null,
    metrics,
    hasSeries: Boolean(real?.tiene_series),
    simulatedOnly: runs.length > 0 && runs.every((r) => r.proveedor === "mock"),
    reason: real?.clasificacion_razon ?? latestRun?.clasificacion_razon ?? null,
    flags: overfitFlags(metrics),
    stages: stagesOf(status, experiments.length, Boolean(real)),
    version: h.version,
    parentId: h.parent_id,
  };
}

const exceso = (r: Research) => r.metrics?.referencia?.exceso_sharpe;

/** Strongest documented result: validated ones first, then mixed. Never a
 *  rejected or unclassified one. Ranked by deflated Sharpe, then by excess. */
export function bestDocumented(all: Research[]): Research | null {
  for (const status of ["validated", "mixed"] as const) {
    const pool = all.filter((r) => r.status === status && r.metrics);
    if (pool.length) {
      return [...pool].sort(
        (a, b) => (dsrOf(b.metrics) ?? -1) - (dsrOf(a.metrics) ?? -1) || (exceso(b) ?? -99) - (exceso(a) ?? -99),
      )[0];
    }
  }
  return null;
}

export function countByStatus(all: Research[]): Record<Status, number> {
  const out = { pending: 0, running: 0, completed: 0, validated: 0, rejected: 0, mixed: 0, inconclusive: 0, failed: 0 };
  for (const r of all) out[r.status] += 1;
  return out;
}

export function universeLabel(r: Pick<Research, "universe" | "universeText">, max = 3): string {
  if (r.universe.length) {
    const head = r.universe.slice(0, max).join(", ");
    return r.universe.length > max ? `${head} +${r.universe.length - max}` : head;
  }
  return r.universeText || "—";
}

export type Criterion = { label: string; value: string; threshold: string; pass: boolean | null; decisive: boolean };

/** English checklist of a stored policy evaluation: each measured value next
 *  to the threshold recorded with that evaluation. The verdict itself is the
 *  engine's (`evaluation.estado`); this only lays out its inputs. */
export function criteriaOf(m: Metrics, params: Record<string, number>): Criterion[] {
  const out: Criterion[] = [];
  const dsr = dsrOf(m);
  if (dsr !== null && isNum(params.dsr_umbral)) {
    out.push({ label: "Deflated Sharpe", value: dsrText(m), threshold: `at least ${params.dsr_umbral}`, pass: dsr >= params.dsr_umbral, decisive: true });
  }
  if (isNum(m.placebo_p_valor) && isNum(params.placebo_p_valor_umbral)) {
    out.push({
      label: "Placebo p-value",
      value: m.placebo_p_valor.toFixed(3),
      threshold: `at most ${params.placebo_p_valor_umbral}`,
      pass: m.placebo_p_valor <= params.placebo_p_valor_umbral,
      decisive: true,
    });
  }
  if (m.signo_observado) {
    const expected = m.direccion_esperada === "negativa" ? "negativa" : "positiva";
    const word = (s: string) => (s === "negativa" ? "Negative" : "Positive");
    out.push({ label: "Direction of the effect", value: word(m.signo_observado), threshold: word(expected), pass: m.signo_observado === expected, decisive: true });
  }
  const wf = walkForwardConsistency(m);
  if (wf && isNum(params.walkforward_consistencia_minima)) {
    out.push({
      label: "Walk-forward consistency",
      value: `${wf.same} of ${wf.total} blocks`,
      threshold: `at least ${Math.round(params.walkforward_consistencia_minima * 100)}%`,
      pass: wf.same / wf.total >= params.walkforward_consistencia_minima,
      decisive: true,
    });
  }
  if (isNum(m.n_trades)) {
    if (isNum(params.min_profit_factor)) {
      const unbounded = m.n_trades > 0 && (m.profit_factor === null || m.profit_factor === undefined);
      out.push({
        label: "Profit factor",
        value: unbounded ? "No losing trades" : isNum(m.profit_factor) ? m.profit_factor.toFixed(2) : "—",
        threshold: `at least ${params.min_profit_factor}`,
        pass: m.n_trades === 0 ? false : unbounded || (m.profit_factor as number) >= params.min_profit_factor,
        decisive: true,
      });
    }
    if (isNum(params.min_trades)) {
      out.push({ label: "Trades", value: String(m.n_trades), threshold: `at least ${params.min_trades}`, pass: m.n_trades >= params.min_trades, decisive: false });
    }
  }
  if (m.comparacion_requerida) {
    const c = m.comparacion;
    const ok = c && !c.error && isNum(c.dm_p_valor);
    out.push({
      label: "Beats the base forecast (Diebold-Mariano)",
      value: ok ? `p = ${c!.dm_p_valor!.toFixed(3)}, ${c!.menor_error === "tratamiento" ? "lower" : "not lower"} error` : "Not available",
      threshold: `lower error, p at most ${params.placebo_p_valor_umbral}`,
      pass: ok ? c!.menor_error === "tratamiento" && c!.dm_p_valor! <= params.placebo_p_valor_umbral : false,
      decisive: true,
    });
  }
  if (isNum(params.reproducciones_oos_minimas) && params.reproducciones_oos_minimas > 0) {
    out.push({
      label: "Independent out-of-sample reproductions",
      value: "See engine record",
      threshold: `at least ${params.reproducciones_oos_minimas}`,
      pass: null,
      decisive: true,
    });
  }
  return out;
}

export type Activity = { at: string; kind: "result" | "hypothesis" | "decision"; title: string; detail: string; code?: string; status?: Status };

export function activityOf(research: Research[], decisions: { siguiente_paso: string; razon: string; created_at: string }[], limit = 12): Activity[] {
  const out: Activity[] = [];
  for (const r of research) {
    out.push({ at: r.createdAt, kind: "hypothesis", title: `${r.code} registered`, detail: r.name, code: r.code });
    if (r.resultDate) {
      out.push({ at: r.resultDate, kind: "result", title: `${r.code} backtested`, detail: r.name, code: r.code, status: r.status });
    }
  }
  for (const d of decisions) out.push({ at: d.created_at, kind: "decision", title: "Research decision", detail: d.siguiente_paso });
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** Only the fields cards and charts need, to keep client payloads small. */
export function slim(r: Research): Research {
  const m = r.metrics;
  return {
    ...r,
    description: r.description.length > 220 ? `${r.description.slice(0, 220)}…` : r.description,
    universe: r.universe.slice(0, 40),
    reason: null,
    metrics: m && {
      sharpe_sin_ajustar: m.sharpe_sin_ajustar,
      cagr: m.cagr,
      max_drawdown: m.max_drawdown,
      vol_anualizada: m.vol_anualizada,
      dsr: m.dsr,
      dsr_v2: m.dsr_v2,
      dsr_aprox: m.dsr_aprox,
      referencia: m.referencia && { exceso_sharpe: m.referencia.exceso_sharpe, cagr: m.referencia.cagr, sharpe: m.referencia.sharpe },
    },
  };
}
