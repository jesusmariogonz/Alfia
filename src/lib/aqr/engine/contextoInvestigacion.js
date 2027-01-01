/* Resumen corto del mapa de investigación para DECIDE: saturación por
   dirección, reparto de capacidad y lecciones. Solo lee. */

import { listHipotesisUI, listExperimentosUI, listResultadosUI, listFuentesUI } from "../db";
import { asJson } from "../json";
import { normalizarFrecuencia } from "./heuristicasFeatures";
import { filasDeInvestigacion, mapaDirecciones, reparto, lecciones } from "./researchMap";

export async function contextoParaDecide() {
  const [hipotesis, experimentos, resultados, fuentes] = await Promise.all([
    listHipotesisUI(), listExperimentosUI(), listResultadosUI(), listFuentesUI(),
  ]);
  const experimento = new Map(experimentos.map((e) => [e.id, e]));
  const corridas = new Map();
  // Vienen de la más nueva a la más vieja: manda la primera de cada hipótesis.
  for (const r of resultados) {
    const e = experimento.get(r.experiment_id);
    const metricas = asJson(r.metricas);
    if (!e || r.proveedor === "mock" || typeof metricas?.sharpe_sin_ajustar !== "number" || corridas.has(e.hypothesis_id)) continue;
    corridas.set(e.hypothesis_id, { hypothesisId: e.hypothesis_id, metricas, frecuencia: normalizarFrecuencia(asJson(e.config)?.frecuencia) });
  }
  const academicas = new Set(fuentes.filter((f) => f.tipo === "paper" && f.hipotesis_id).map((f) => f.hipotesis_id));
  const filas = filasDeInvestigacion(hipotesis, [...corridas.values()], academicas);
  const mapa = mapaDirecciones(filas).filter((d) => d.total > 0 || d.datos !== "partial");
  const plan = reparto(filas);
  const fallos = lecciones(filas.filter((f) => f.estado === "REJECTED" || f.estado === "MIXED"));
  return [
    "Mapa de investigación (dirección: probadas, defendibles hoy, estado, datos):",
    ...mapa.map((d) => `- ${d.nombre}: ${d.probadas}, ${d.defendibles}, ${d.estado}, ${d.datos === "partial" ? `datos parciales (${d.nota})` : "probable"}`),
    `Reparto de capacidad en las últimas ${plan.muestra} hipótesis (real vs objetivo): ${plan.partes.map((p) => `${p.nombre} ${Math.round(p.real * 100)}% vs ${p.objetivo * 100}%`).join("; ")}.`,
    "Lecciones de las rechazadas y mixtas:",
    ...fallos.slice(0, 4).map((l) => `- ${l.titulo}: ${l.casos} de ${l.de}${l.masEn ? `, sobre todo en ${l.masEn.nombre}` : ""}. ${l.consejo}`),
  ].join("\n");
}
