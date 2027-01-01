/* Evidence tiers. Fixed rules over stored measurements; they never change a
   verdict, they only say how far the evidence for a result goes. */

import { dsrOf, type Research } from "./model";

export type Tier = 0 | 1 | 2 | 3 | 4;

export const TIERS: { tier: Exclude<Tier, 0>; label: string; rule: string }[] = [
  { tier: 1, label: "Promising", rule: "Validated or mixed on its original backtest." },
  { tier: 2, label: "Statistically defensible", rule: "Validated, and today still has corrected deflated Sharpe of 0.80 or more, placebo p of 0.20 or less, in the expected direction." },
  { tier: 3, label: "Robust out of sample", rule: "Defensible, and the frozen code held up on data that did not exist when it was designed." },
  { tier: 4, label: "Portfolio consideration", rule: "Robust, and also passes the strict deployment profile. Never a trading authorisation." },
];

export type Confirmation = { hypothesis_id: number; experiment_id: number; veredicto: string };

/** Latest confirmation per experiment (rows arrive newest first). */
export function latestConfirmations(rows: Confirmation[]): Map<number, string[]> {
  const seen = new Set<number>();
  const out = new Map<number, string[]>();
  for (const r of rows) {
    if (seen.has(r.experiment_id)) continue;
    seen.add(r.experiment_id);
    out.set(r.hypothesis_id, [...(out.get(r.hypothesis_id) ?? []), r.veredicto]);
  }
  return out;
}

export function tierOf(r: Research, confirmations: string[] = []): Tier {
  if (r.status !== "validated" && r.status !== "mixed") return 0;
  const m = r.metrics;
  const dsr = dsrOf(m);
  const direction = !m?.direccion_esperada || !m.signo_observado || m.signo_observado === m.direccion_esperada;
  const defensible = r.status === "validated" && dsr !== null && dsr >= 0.8 && typeof m?.placebo_p_valor === "number" && m.placebo_p_valor <= 0.2 && direction;
  if (!defensible) return 1;
  const held = confirmations.includes("SE_SOSTIENE") && !confirmations.includes("NO_SE_SOSTIENE");
  if (!held) return 2;
  return r.passedProfile === "DEPLOYMENT" ? 4 : 3;
}
