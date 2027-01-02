import "server-only";
import { cache } from "react";
import { costoTotalInvestigacion, listConfirmacionesUI, listFuentesUI, listarFichas } from "@/lib/aqr/db";
import { filasDeInvestigacion, mapaDirecciones, reparto, lecciones, direccionDe, DIRECCIONES, OTRA } from "@/lib/aqr/engine/researchMap";
import { normalizarFrecuencia } from "@/lib/aqr/engine/heuristicasFeatures";
import { asJson } from "@/lib/aqr/json";
import { getLabRaw, type Lab } from "./data";
import { enDeep } from "@/lib/i18n/aqr-en";
import { latestConfirmations, tierOf, type Confirmation, type Tier } from "./tiers";
import { dsrOf, type Research } from "./model";

export type Card = {
  dimensiones: Record<string, number>;
  puntaje: number | null;
  autores: string | null;
  anio: string | null;
  metodologia: string | null;
  mercado_probado: string | null;
  limitaciones: string | null;
  replicacion: string | null;
  variable_explicativa: string | null;
  adaptacion: string | null;
  diferencias: string | null;
  en_contra: string | null;
};

export type Source = {
  id: number;
  titulo: string;
  url: string | null;
  tipo: string;
  licencia: string | null;
  viable: boolean | null;
  viable_razon: string | null;
  puntaje: number | null;
  familia: string | null;
  created_at: string;
  hipotesis_id: number | null;
  hipotesis_codigo: string | null;
};

export type Item = Research & { tier: Tier; direction: string; card: Card | null; confirmations: string[] };

export const DIRECTION_NAME: Record<string, string> = Object.fromEntries([...DIRECCIONES, OTRA].map((d) => [d.id, d.nombre]));

/** Everything the discovery, map, validation and vault pages share. Extra
 *  reads fail softly: a page shows less, never something made up. */
export const getEvidence = cache(async () => {
  const lab: Lab | null = await getLabRaw();
  if (!lab) return null;
  const soft = <T,>(p: Promise<T>, fallback: T, what: string) =>
    p.catch((err) => {
      console.error(`AQR: could not read ${what}`, err);
      return fallback;
    });
  const [confirmationRows, cardRows, sourceRows, totalCost] = await Promise.all([
    soft(listConfirmacionesUI() as unknown as Promise<Confirmation[]>, [], "confirmations"),
    soft(listarFichas() as unknown as Promise<{ hypothesis_id: number; ficha: unknown }[]>, [], "cards"),
    soft(listFuentesUI() as unknown as Promise<Source[]>, [], "sources"),
    soft<number | null>(costoTotalInvestigacion(), null, "costs"),
  ]);
  const sources = sourceRows.map((s) => ({ ...s, created_at: new Date(s.created_at).toISOString() }));
  const confirmations = latestConfirmations(confirmationRows);
  const cards = new Map(cardRows.map((c) => [c.hypothesis_id, asJson(c.ficha) as Card]));

  const items: Item[] = lab.research.map((r) => ({
    ...r,
    tier: tierOf(r, confirmations.get(r.id)),
    direction: direccionDe({ nombre: r.name, descripcion: r.description, fundamento: lab.hypotheses.find((h) => h.id === r.id)?.fundamento }),
    card: cards.get(r.id) ?? null,
    confirmations: confirmations.get(r.id) ?? [],
  }));

  const academic = new Set(sources.filter((s) => s.tipo === "paper" && s.hipotesis_id).map((s) => s.hipotesis_id!));
  const filas = filasDeInvestigacion(
    lab.hypotheses,
    lab.research.filter((r) => r.metrics).map((r) => {
      const config = lab.experiments.find((e) => e.id === r.experimentId)?.config as { frecuencia?: string } | null | undefined;
      return { hypothesisId: r.id, metricas: r.metrics, frecuencia: normalizarFrecuencia(config?.frecuencia) };
    }),
    academic,
  );

  const verdicts = [...confirmations.values()].flat();
  const held = verdicts.filter((v) => v === "SE_SOSTIENE").length;
  const tested = verdicts.filter((v) => v === "SE_SOSTIENE" || v === "NO_SE_SOSTIENE").length;

  return enDeep({
    lab,
    items,
    sources,
    map: mapaDirecciones(filas),
    allocation: reparto(filas),
    lessons: lecciones(filas.filter((f) => f.estado === "REJECTED" || f.estado === "MIXED")),
    outOfSample: { held, tested },
    totalCost,
  });
});

/** Registered → backtested → each tier, counting everything that reached it. */
export function funnel(items: Item[]) {
  const at = (tier: number) => items.filter((i) => i.tier >= tier).length;
  return [
    { label: "Registered", n: items.length },
    { label: "Backtested", n: items.filter((i) => i.metrics).length },
    { label: "Promising", n: at(1) },
    { label: "Statistically defensible", n: at(2) },
    { label: "Robust out of sample", n: at(3) },
    { label: "Portfolio consideration", n: at(4) },
  ];
}

export const byEvidence = (a: Item, b: Item) =>
  b.tier - a.tier || (dsrOf(b.metrics) ?? -1) - (dsrOf(a.metrics) ?? -1) || (b.metrics?.referencia?.exceso_sharpe ?? -99) - (a.metrics?.referencia?.exceso_sharpe ?? -99);
