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
import { lineasContinuables, validarContinuacion, lineasExtendibles, validarExtension, codigoDeVersion, MAX_VERSIONES } from "@/lib/aqr/engine/versiones";
import { DOMINIOS } from "@/lib/aqr/engine/discover";
import { contextoParaDecide } from "./contextoInvestigacion";

const SYSTEM = `Eres el investigador cuantitativo de AQR, en la etapa DECIDE de su ciclo de investigación.
Con el estado actual del laboratorio (cuántas hipótesis hay en cada estado, aprendizajes recientes), decide la
dirección de investigación del siguiente ciclo. Considera: potencial estadístico de la línea, evidencia ya
acumulada a favor o en contra, costo computacional (preferir CPU sobre lo que requeriría GPU o datos costosos),
novedad (evitar repetir una línea ya rechazada sin una razón nueva), diversificación frente a lo ya investigado, y
riesgo de sobreajuste si se insiste en la misma familia de hipótesis.

El estado del laboratorio incluye un campo "resultado_de_tu_ultima_recomendacion": qué pasó DE VERDAD este mismo
ciclo con la recomendación que diste la vez anterior (si DISCOVER encontró algo en ese dominio, si HYPOTHESIZE
formuló una hipótesis fiel a lo que pediste o derivó hacia otra cosa por el paper que encontró, y si VALIDATE llegó
a un veredicto real). Léelo antes de decidir: si tu recomendación anterior se cumplió y el resultado fue malo, no la
repitas con las mismas palabras (seguirá derivando igual); si nunca se intentó de verdad (DISCOVER no encontró nada,
o HYPOTHESIZE se desvió a un tema distinto), decide si insistir con más detalle (usa "busqueda_especifica" para
acotar la búsqueda) o cambiar de dirección.

Recibes también TODAS las hipótesis ya probadas con su resultado. Antes de recomendar una línea, búscala ahí: no la
llames nueva si ya se probó (con ese nombre u otro muy parecido), y si aun así la recomiendas, cita los códigos y di
qué sería distinto de verdad.

Además decides si vale la pena CONTINUAR una hipótesis ya probada con una versión nueva (máximo ${MAX_VERSIONES} por línea).
Solo de la lista de candidatas, y solo si sus números dan una pista concreta: placebo bajo, resultado que mejora mucho con
menos costos, o un fallo identificable en cómo se probó o en la salida, el tamaño o la frecuencia de la regla. El cambio
es UNO, con una razón económica o estadística escrita antes de verlo; no sirve ajustar parámetros hasta que salga bien.
Universo, periodo y costos no se pueden cambiar. Si ninguna lo merece (lo normal), "continuar" es null.

También decides si vale la pena EXTENDER una línea ya VALIDATED con una versión nueva (de la lista separada de
"Candidatas a extender", máximo ${MAX_VERSIONES} por línea) -- a diferencia de "continuar" (que es para una idea
TODAVÍA no probada, un solo ajuste de parámetro), "extender" es para construir sobre un mecanismo que YA funcionó:
agregar una variable o predictor genuinamente nuevo al mismo enfoque (ej. "agregar semivarianza realizada y
componente de saltos como predictores adicionales en el mismo modelo HAR que ya validó AQR-056", no solo cambiar un
número). Sigue siendo una sola extensión concreta, con su propia razón escrita antes de verla. Universo, periodo y
costos se heredan igual que en "continuar". Esta es la vía correcta cuando la idea que tienes en mente parte
explícitamente de un código ya validado -- NUNCA la describas solo en "siguiente_paso" esperando que DISCOVER
encuentre por casualidad el paper correcto: ese texto solo orienta una búsqueda de literatura nueva, no vuelve a
tocar el código de una hipótesis que ya existe. Si ninguna extensión concreta se te ocurre, "extender" es null.

También decides si poner en OBSERVACIÓN una hipótesis que ya aprobó con datos no vistos: se anotan sus señales cada
día, sin órdenes, para tener más adelante una segunda confirmación independiente. Solo de la lista "Candidatas a
observación"; si la lista está vacía o ninguna aporta (por ejemplo, repite otra que ya se observa), "observar" es null.

El siguiente ciclo busca fuentes en UN dominio de esta lista (usa el id exacto del que corresponda a tu recomendación):
${DOMINIOS.map((d) => `- ${d.id}: ${d.openAlexQuery}`).join("\n")}

Si tu recomendación necesita algo más específico que la búsqueda genérica de ese dominio (ej. no "volatilidad" en
general sino puntualmente "semivarianza realizada y saltos"), escribe además una frase corta EN INGLÉS de búsqueda
para los catálogos académicos (3-8 palabras, términos técnicos, ej. "realized semivariance jump component HAR
volatility forecasting") en "busqueda_especifica" -- se usa tal cual para afinar la consulta a OpenAlex/Semantic
Scholar/Crossref/arXiv en vez de la búsqueda genérica del dominio. Si tu recomendación es genérica (explorar el
dominio en general), déjalo null.

Al final recibes el mapa de investigación. Úsalo para repartir la capacidad: favorece el bloque con más déficit
frente a su objetivo (familias nuevas, anomalías documentadas, profundizar señales, modelos no lineales), no pidas
más variaciones en una dirección marcada "Saturation risk" y nunca recomiendes algo que necesite datos que no hay.
Antes de recomendar, di en "razon" por qué la idea podría ser falsa.

Escribe en INGLÉS todos los textos libres del JSON (siguiente_paso, razon, cambio, extension): se muestran tal cual
en el sitio, que está en inglés. Las claves, los códigos y el id del dominio no cambian.

Responde ÚNICAMENTE con JSON:
{
  "dominio": "id exacto de la lista, o null si ninguno corresponde",
  "busqueda_especifica": "frase corta en inglés para acotar la búsqueda académica, o null si la búsqueda genérica del dominio ya basta",
  "siguiente_paso": "una frase accionable en inglés (ej. 'Explore volume anomalies in small caps' o 'Pause return-predictability, saturated with rejections; prioritize market-regimes')",
  "razon": "2-4 frases citando los criterios de arriba con los números reales que se te dieron, no genéricas",
  "continuar": null | {"codigo": "de la lista de candidatas a continuar", "cambio": "el único cambio, concreto", "razon": "qué número lo motiva y por qué debería ayudar"},
  "extender": null | {"codigo": "de la lista de candidatas a extender", "extension": "la variable o predictor nuevo que se agrega, concreto", "razon": "qué número lo motiva y por qué debería ayudar"},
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

/** Igual que candidatasTexto, pero para líneas VALIDATED: se muestran
 *  todas (no solo por placebo) porque son pocas frente al total y cada
 *  una es, por definición, un mecanismo que ya demostró funcionar -- la
 *  base real que tiene sentido extender. */
function extendiblesTexto(extendibles) {
  return extendibles
    .map((c) => {
      const m = c.metricas || {};
      return `${c.codigo} (${c.estado}, ${c.versiones} versión/es): ${c.nombre} | sharpe ${m.sharpe_sin_ajustar} vs referencia ` +
        `${m.referencia?.sharpe}, placebo ${m.placebo_p_valor}, DSR ${m.dsr_v2 ?? m.dsr}, operaciones ${m.n_trades}`;
    })
    .join("\n") || "(ninguna disponible: hay una versión en curso, o ninguna línea VALIDATED sin extender ya)";
}

function observacionTexto(porObservar, observando) {
  const lista = porObservar
    .map((c) => `${c.codigo}: ${c.nombre} | datos no vistos: sharpe ${c.metricas?.sharpe_sin_ajustar}, placebo ${c.metricas?.placebo_p_valor}, operaciones ${c.metricas?.n_trades}`)
    .join("\n") || "(ninguna)";
  return `${lista}\nYa en observación: ${observando.map((o) => `${o.codigo} (${o.nombre})`).join(", ") || "ninguna"}`;
}

async function intentarDecision({ mapa, resumenEstado, historial, candidatas, extendibles, porObservar, observando, tier, razonRouting }) {
  const taskId = globalThis.crypto.randomUUID();
  const r = await getLlmProvider().llamar({
    taskId,
    tipoTarea: "investigacion_multipaso",
    tier,
    system: SYSTEM,
    messages: [{ role: "user", content: `Estado actual del laboratorio:\n${JSON.stringify(resumenEstado, null, 2)}\n\nHipótesis ya probadas:\n${historialTexto(historial)}\n\nCandidatas a continuar:\n${candidatasTexto(candidatas)}\n\nCandidatas a extender:\n${extendiblesTexto(extendibles)}\n\nCandidatas a observación:\n${observacionTexto(porObservar, observando)}${mapa ? `\n\n${mapa}` : ""}` }],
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
  const extendibles = lineasExtendibles(filas).filter((c) => c.metricas);
  const porObservar = await listCandidatasObservacion();
  const observando = (await listObservaciones()).filter((o) => o.estado !== "ANULADA");
  // El mapa orienta; si no se puede armar, DECIDE sigue como antes.
  let mapa = "";
  try {
    mapa = await contextoParaDecide();
  } catch (err) {
    console.error("AQR: DECIDE sin mapa de investigación:", err.message || err);
  }
  let costoAcumulado = 0;
  let intento = await intentarDecision({ mapa, resumenEstado, historial, candidatas, extendibles, porObservar, observando, tier: decision.tier, razonRouting: decision.razon });
  costoAcumulado += intento.costoUsd || 0;

  if (!intento.ok && (intento.error === "Respuesta del modelo no se pudo interpretar como JSON." || intento.error === "JSON inválido en la respuesta del modelo.")) {
    intento = await intentarDecision({ mapa, resumenEstado, historial, candidatas, extendibles, porObservar, observando, tier: decision.tier, razonRouting: `${decision.razon} (reintento tras respuesta no interpretable)` });
    costoAcumulado += intento.costoUsd || 0;
  }

  if (!intento.ok) {
    return { ok: false, error: intento.error, costoUsd: costoAcumulado };
  }

  // Un id inventado se descarta: DISCOVER cae a su selección de siempre.
  const dominio = DOMINIOS.some((d) => d.id === intento.parsed.dominio) ? intento.parsed.dominio : null;
  const busquedaEspecifica = typeof intento.parsed.busqueda_especifica === "string" && intento.parsed.busqueda_especifica.trim()
    ? intento.parsed.busqueda_especifica.trim()
    : null;
  const dec = await registrarDecision({ sessionId, siguientePaso: intento.parsed.siguiente_paso, razon: intento.parsed.razon, dominio, busquedaEspecifica });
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
  let extension = null;
  // Comparte exactamente el mismo mecanismo de versionado que "continuar"
  // (crearVersionHipotesis + DESIGN hereda universo/periodo/costos del
  // padre vía CLAVES_HEREDADAS en design.js) -- la única diferencia real
  // entre "continuar" y "extender" es CUÁLES líneas son candidatas
  // (lineasExtendibles exige VALIDATED) y qué tan grande puede ser el
  // cambio (un predictor/variable nueva, no solo un parámetro). Nunca
  // coinciden en la misma candidata si ambas vinieran llenas (version y
  // extension se crean como hijas independientes, cada una del mismo
  // padre), pero eso es responsabilidad del prompt, no una regla dura
  // aquí -- no hay razón para prohibirlo en código.
  const extenderProp = validarExtension(intento.parsed.extender, extendibles);
  if (extenderProp) {
    const { padre, extension: cambio, razon } = extenderProp;
    const n = padre.versiones + 1;
    const hija = await crearVersionHipotesis({
      sessionId, padreId: padre.id, codigo: codigoDeVersion(padre.codigo, n), version: n, cambio, razon,
    });
    await registrarAprendizaje({
      sessionId, hypothesisId: hija.id, tipo: "nota",
      contenido: `${hija.codigo}: DECIDE decidió extender ${padre.codigo} (ya VALIDATED). Extensión: ${cambio} Razón: ${razon}`,
    });
    extension = { codigo: hija.codigo, padre: padre.codigo, extension: cambio };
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
  return { ok: true, decision: dec, version, extension, observacion, costoUsd: costoAcumulado };
}
