/* ============================================================
   DECIDE — qué investigar después y por qué. Cierra el ciclo
   DISCOVER→DECIDE: con el estado actual del conocimiento acumulado
   (conteos por estado, aprendizajes recientes), Claude razona la
   siguiente dirección considerando potencial estadístico, evidencia
   acumulada, costo computacional, novedad, diversificación frente a lo
   ya investigado y riesgo de sobreajuste — los mismos criterios que
   pide el encargo original.
   ============================================================ */

import { ultimaSesionCerrada } from "./observar";
import { listCandidatasObservacion, listObservaciones, crearObservacion } from "@/lib/aqr/db";
import { elegirModelo } from "@/lib/llm/router";
import { getLlmProvider } from "@/lib/aqr/llm";
import {
  registrarDecision, obtenerResumenHipotesisPasadas, listHipotesisParaVersiones, crearVersionHipotesis, registrarAprendizaje,
} from "@/lib/aqr/db";
import { lineasContinuables, validarContinuacion, codigoDeVersion, MAX_VERSIONES } from "@/lib/aqr/engine/versiones";
import { DOMINIOS } from "@/lib/aqr/engine/discover";

const SYSTEM = `Eres el investigador cuantitativo de AQR, en la etapa DECIDE de su ciclo de investigación.
Con el estado actual del laboratorio (cuántas hipótesis hay en cada estado, aprendizajes recientes), decide la
dirección de investigación del siguiente ciclo. Considera: potencial estadístico de la línea, evidencia ya
acumulada a favor o en contra, costo computacional (preferir CPU sobre lo que requeriría GPU o datos costosos),
novedad (evitar repetir una línea ya rechazada sin una razón nueva), diversificación frente a lo ya investigado, y
riesgo de sobreajuste si se insiste en la misma familia de hipótesis.

Recibes también TODAS las hipótesis ya probadas con su resultado. Antes de recomendar una línea, búscala ahí: no la
llames nueva si ya se probó (con ese nombre u otro muy parecido), y si aun así la recomiendas, cita los códigos y di
qué sería distinto de verdad.

Además decides si vale la pena CONTINUAR una hipótesis ya probada con una versión nueva (máximo ${MAX_VERSIONES} por línea).
Solo de la lista de candidatas, y solo si sus números dan una pista concreta: placebo bajo, resultado que mejora mucho con
menos costos, o un fallo identificable en cómo se probó o en la salida, el tamaño o la frecuencia de la regla. El cambio
es UNO, con una razón económica o estadística escrita antes de verlo; no sirve ajustar parámetros hasta que salga bien.
Universo, periodo y costos no se pueden cambiar. Si ninguna lo merece (lo normal), "continuar" es null.

También decides si poner en OBSERVACIÓN una hipótesis que ya aprobó con datos no vistos: se anotan sus señales cada
día, sin órdenes, para tener más adelante una segunda confirmación independiente. Solo de la lista "Candidatas a
observación"; si la lista está vacía o ninguna aporta (por ejemplo, repite otra que ya se observa), "observar" es null.

El siguiente ciclo busca fuentes en UN dominio de esta lista (usa el id exacto del que corresponda a tu recomendación):
${DOMINIOS.map((d) => `- ${d.id}: ${d.openAlexQuery}`).join("\n")}

Responde ÚNICAMENTE con JSON:
{
  "dominio": "id exacto de la lista, o null si ninguno corresponde",
  "siguiente_paso": "una frase accionable (ej. 'Explorar anomalías de volumen en small-caps' o 'Pausar return-predictability, saturado de rechazos; priorizar market-regimes')",
  "razon": "2-4 frases citando los criterios de arriba con los números reales que se te dieron, no genéricas",
  "continuar": null | {"codigo": "de la lista de candidatas", "cambio": "el único cambio, concreto", "razon": "qué número lo motiva y por qué debería ayudar"},
  "observar": null | {"codigo": "de la lista de candidatas a observación", "razon": "con sus números"}
}`;

function historialTexto(historial) {
  return historial
    .map((h) => `${h.codigo} ${h.clasificacion}: ${h.nombre} [${(h.universo || "N/D").slice(0, 60)}]`)
    .join("\n") || "(ninguna todavía)";
}

/** Las 4 más recientes (para que un resultado nuevo siempre se considere una
 *  vez) y las de placebo más bajo, con los números que permiten juzgarlas. */
function candidatasTexto(candidatas) {
  const p = (c) => c.metricas?.placebo_p_valor ?? 1;
  const recientes = [...candidatas].sort((a, b) => b.id - a.id).slice(0, 4);
  const resto = candidatas.filter((c) => !recientes.includes(c)).sort((a, b) => p(a) - p(b)).slice(0, 16);
  return [...recientes, ...resto]
    .map((c) => {
      const m = c.metricas || {};
      const costos = (m.sensibilidad_costos || []).map((s) => `${s.costo}:${s.sharpe}`).join(" ");
      return `${c.codigo} (${c.estado}, ${c.versiones} versión/es): ${c.nombre} | sharpe ${m.sharpe_sin_ajustar} vs referencia ` +
        `${m.referencia?.sharpe}, placebo ${m.placebo_p_valor}, operaciones ${m.n_trades}, sharpe por costo ${costos || "N/D"}`;
    })
    .join("\n") || "(ninguna disponible: hay una versión en curso o no hay líneas abiertas)";
}

function observacionTexto(porObservar, observando) {
  const lista = porObservar
    .map((c) => `${c.codigo}: ${c.nombre} | datos no vistos: sharpe ${c.metricas?.sharpe_sin_ajustar}, placebo ${c.metricas?.placebo_p_valor}, operaciones ${c.metricas?.n_trades}`)
    .join("\n") || "(ninguna)";
  return `${lista}\nYa en observación: ${observando.map((o) => `${o.codigo} (${o.nombre})`).join(", ") || "ninguna"}`;
}

async function intentarDecision({ resumenEstado, historial, candidatas, porObservar, observando, tier, razonRouting }) {
  const taskId = globalThis.crypto.randomUUID();
  const r = await getLlmProvider().llamar({
    taskId,
    tipoTarea: "investigacion_multipaso",
    tier,
    system: SYSTEM,
    messages: [{ role: "user", content: `Estado actual del laboratorio:\n${JSON.stringify(resumenEstado, null, 2)}\n\nHipótesis ya probadas:\n${historialTexto(historial)}\n\nCandidatas a continuar:\n${candidatasTexto(candidatas)}\n\nCandidatas a observación:\n${observacionTexto(porObservar, observando)}` }],
    // Con todo el historial, el razonamiento ya no cabe en 6000 (sesión 262).
    maxTokens: 16000,
    effort: "low",
    razonRouting,
  });

  if (!r.ok) return { ok: false, error: r.error || `API respondió ${r.status}`, costoUsd: r.costoUsd || 0 };
  if (r.stopReason === "max_tokens") {
    return { ok: false, error: "Respuesta cortada por límite de tokens (maxTokens insuficiente para el razonamiento extendido del modelo).", costoUsd: r.costoUsd };
  }

  const inicio = r.text.indexOf("{");
  const fin = r.text.lastIndexOf("}");
  if (inicio === -1 || fin === -1) {
    return { ok: false, error: "Respuesta del modelo no se pudo interpretar como JSON.", costoUsd: r.costoUsd };
  }

  try {
    const parsed = JSON.parse(r.text.slice(inicio, fin + 1));
    return { ok: true, parsed, costoUsd: r.costoUsd };
  } catch {
    return { ok: false, error: "JSON inválido en la respuesta del modelo.", costoUsd: r.costoUsd };
  }
}

/** @param {{sessionId: number, resumenEstado: object}} args */
export async function decidirSiguientePaso({ sessionId, resumenEstado }) {
  const perfil = { tipo: "investigacion_multipaso", complejidad: "alta", razonamiento: true, costoError: "medio" };
  const decision = elegirModelo(perfil);

  // DeepSeek en modo "thinking" a veces deja la respuesta final vacía o sin
  // JSON interpretable -- un glitch transitorio del modelo, no un problema
  // de la lógica de DECIDE (el mismo estado y prompt, reintentado, suele
  // salir bien). No hay nada que perder reintentando una vez antes de
  // rendirse: a diferencia de DEVELOP/EXPERIMENT, DECIDE no cambia ningún
  // estado de hipótesis si falla, solo se queda sin recomendación.
  const historial = await obtenerResumenHipotesisPasadas(1000);
  const filas = await listHipotesisParaVersiones();
  const candidatas = lineasContinuables(filas).filter((c) => c.metricas);
  const porObservar = await listCandidatasObservacion();
  const observando = (await listObservaciones()).filter((o) => o.estado !== "ANULADA");
  let costoAcumulado = 0;
  let intento = await intentarDecision({ resumenEstado, historial, candidatas, porObservar, observando, tier: decision.tier, razonRouting: decision.razon });
  costoAcumulado += intento.costoUsd || 0;

  if (!intento.ok && (intento.error === "Respuesta del modelo no se pudo interpretar como JSON." || intento.error === "JSON inválido en la respuesta del modelo.")) {
    intento = await intentarDecision({ resumenEstado, historial, candidatas, porObservar, observando, tier: decision.tier, razonRouting: `${decision.razon} (reintento tras respuesta no interpretable)` });
    costoAcumulado += intento.costoUsd || 0;
  }

  if (!intento.ok) {
    return { ok: false, error: intento.error, costoUsd: costoAcumulado };
  }

  // Un id inventado se descarta: DISCOVER cae a su selección de siempre.
  const dominio = DOMINIOS.some((d) => d.id === intento.parsed.dominio) ? intento.parsed.dominio : null;
  const dec = await registrarDecision({ sessionId, siguientePaso: intento.parsed.siguiente_paso, razon: intento.parsed.razon, dominio });
  let version = null;
  const continuar = validarContinuacion(intento.parsed.continuar, candidatas);
  if (continuar) {
    const { padre, cambio, razon } = continuar;
    const n = padre.versiones + 1;
    const hija = await crearVersionHipotesis({
      sessionId, padreId: padre.id, codigo: codigoDeVersion(padre.codigo, n), version: n, cambio, razon,
    });
    await registrarAprendizaje({
      sessionId, hypothesisId: hija.id, tipo: "nota",
      contenido: `${hija.codigo}: DECIDE decidió continuar ${padre.codigo}. Cambio: ${cambio} Razón: ${razon}`,
    });
    version = { codigo: hija.codigo, padre: padre.codigo, cambio };
  }
  let observacion = null;
  const elegida = porObservar.find((c) => c.codigo === intento.parsed.observar?.codigo);
  if (elegida && intento.parsed.observar.razon) {
    const motivo = String(intento.parsed.observar.razon);
    const creada = await crearObservacion({ experimentId: elegida.experiment_id, sessionId, motivo, inicio: ultimaSesionCerrada().hoy });
    if (creada) {
      await registrarAprendizaje({
        sessionId, hypothesisId: elegida.hypothesis_id, tipo: "nota",
        contenido: `${elegida.codigo}: DECIDE la puso en observación (sin órdenes) desde ${creada.inicio}. ${motivo}`,
      });
      observacion = { codigo: elegida.codigo, inicio: creada.inicio };
    }
  }
  return { ok: true, decision: dec, version, observacion, costoUsd: costoAcumulado };
}
