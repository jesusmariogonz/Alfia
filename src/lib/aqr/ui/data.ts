import "server-only";
import { cache } from "react";
import {
  getControlSettings,
  listHipotesisUI,
  listExperimentosUI,
  listResultadosUI,
  listEvaluacionesPolicyUI,
  listResearchDecisions,
  listLearningRecords,
} from "@/lib/aqr/db";
import { clasificarFamilia, dsrCorregido } from "@/lib/aqr/engine/memoria";
import { normalizarFrecuencia } from "@/lib/aqr/engine/heuristicasFeatures";
import {
  buildResearch,
  FAMILY_LABEL,
  type ExperimentRow,
  type HypothesisRow,
  type PolicyRow,
  type Research,
  type ResultRow,
} from "./model";
import { asJson } from "@/lib/aqr/json";
import { enDeep } from "@/lib/i18n/aqr-en";

export type Decision = {
  id: number;
  siguiente_paso: string;
  razon: string;
  dominio: string | null;
  busqueda_especifica: string | null;
  created_at: string;
};

export type Note = { id: number; tipo: string; contenido: string; hipotesis_codigo: string | null; created_at: string };

export type Lab = {
  research: Research[];
  hypotheses: HypothesisRow[];
  experiments: ExperimentRow[];
  results: ResultRow[];
  evaluations: PolicyRow[];
  decisions: Decision[];
  notes: Note[];
  paused: boolean | null;
};

const iso = <T>(rows: T[]): T[] =>
  rows.map((row) => {
    const out = { ...row } as Record<string, unknown>;
    for (const [k, v] of Object.entries(out)) if (v instanceof Date) out[k] = v.toISOString();
    return out as T;
  });

/** Notes about sources that came from the private inbox quote the pasted text
 *  in the source title. That text is never shown (see engine/buzon.js). */
export const isPublicNote = (n: { contenido: string }) => !/Buzón:/.test(n.contenido);

/** One snapshot of the lab per request, as stored. Returns null when the
 *  database cannot be reached, so every page can show an honest error state. */
export const getLabRaw = cache(async (): Promise<Lab | null> => {
  try {
    const [hyp, exp, res, evals, decisions, notes, settings] = await Promise.all([
      listHipotesisUI(),
      listExperimentosUI(),
      listResultadosUI(),
      listEvaluacionesPolicyUI(),
      listResearchDecisions(30),
      listLearningRecords(60),
      getControlSettings(),
    ]);
    const hypotheses = iso(hyp as unknown as HypothesisRow[]);
    const experiments = iso(exp as unknown as ExperimentRow[]).map((e) => ({ ...e, config: asJson(e.config) }));
    const config = new Map(experiments.map((e) => [e.id, e.config as { frecuencia?: string } | null]));
    const results = iso(res as unknown as ResultRow[]).map((r) => {
      const metricas = asJson(r.metricas);
      if (!metricas || typeof metricas.dsr_v2 === "number") return { ...r, metricas };
      const hourly = (metricas.periodos_por_anio ?? 0) > 400;
      const frequency = hourly ? "horaria" : normalizarFrecuencia(config.get(r.experiment_id)?.frecuencia);
      const corrected = dsrCorregido(metricas, frequency);
      return { ...r, metricas: corrected ? { ...metricas, dsr_aprox: corrected.valor } : metricas };
    });
    const evaluations = iso(evals as unknown as PolicyRow[]).map((e) => ({ ...e, parametros: asJson(e.parametros) }));

    const byHypothesis = new Map<number, ExperimentRow[]>();
    for (const e of experiments) {
      const list = byHypothesis.get(e.hypothesis_id);
      if (list) list.push(e);
      else byHypothesis.set(e.hypothesis_id, [e]);
    }

    const research = hypotheses.map((h) => {
      const text = [h.nombre, h.descripcion, h.fundamento].filter(Boolean).join(" ");
      return buildResearch(h, byHypothesis.get(h.id) ?? [], results, evaluations, FAMILY_LABEL[String(clasificarFamilia(text))] ?? "Other");
    });

    return {
      research,
      hypotheses,
      experiments,
      results,
      evaluations,
      decisions: iso(decisions as unknown as Decision[]),
      notes: iso(notes as unknown as Note[]).filter(isPublicNote),
      paused: settings ? Boolean((settings as { pausado?: boolean }).pausado) : null,
    };
  } catch (err) {
    console.error("AQR: could not load the lab", err);
    return null;
  }
});

/** The same snapshot in English, for the pages. Logic reads getLabRaw. */
export const getLab = cache(async (): Promise<Lab | null> => enDeep(await getLabRaw()));
