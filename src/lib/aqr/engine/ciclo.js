/* ============================================================
   Orquestador de un ciclo DISCOVER → HYPOTHESIZE → DESIGN → EXPERIMENT
   → DECIDE. FASE 3: disparado manualmente (Control Center o
   POST /api/aqr/ciclo) — la activación programada autónoma es FASE 5.

   Respeta control_settings en todo momento: si está pausado, o si el
   límite de experimentos del mes ya se agotó, el ciclo se salta sin
   gastar nada y queda registrado como tal (nunca corre "gratis" de
   todos modos).

   Ya NO hay presupuesto mensual inventado (quitado 2026-12-28 a
   pedido del usuario) -- el único límite real es el saldo de verdad
   de la cuenta del proveedor LLM activo. DeepSeek tiene un endpoint
   de saldo real (consultarSaldoDeepSeek) que se chequea ANTES de
   arrancar el ciclo; Anthropic no ofrece uno equivalente con una API
   key normal, así que para Anthropic el límite real se descubre
   cuando la llamada falla con el error de saldo agotado (saldoAgotado
   en el resultado de llamarClaude) -- no hay forma honesta de
   adivinarlo antes. getConsumoMes() se conserva solo como dato
   informativo para el Control Center y para DECIDE, nunca como gate.

   EXPERIMENT corre contra el Compute Provider Interface
   (lib/aqr/compute): hoy siempre resuelve en el proveedor mock
   (SIMULADO) salvo que AQR_COMPUTE_PROVIDER=modal y Modal esté
   configurado — ver docs/aqr/04-compute-provider.md.
   ============================================================ */

import {
  getControlSettings,
  getConsumoMes,
  contarExperimentosDelMes,
  contarHipotesisPorEstado,
  contarPruebasParaDsr,
  obtenerHipotesisDesignedPendiente,
  obtenerHipotesisDesignedPorCodigo,
  obtenerHipotesisProposedPendiente,
  obtenerHipotesisProposedPorCodigo,
  obtenerResumenHipotesisPasadas,
  listLearningRecords,
  listResearchSourceUrls,
  listFuentesPendientes,
  listConfigsMedidas,
  guardarPuntajesFuentes,
  listFamiliasRecientes,
  listResearchDecisions,
  crearSesion,
  actualizarSesion,
  actualizarEstadoExperimento,
  actualizarEstadoHipotesis,
  actualizarCodigoSenal,
  registrarAprendizaje,
  registrarVeredictoFuente,
  registrarIntentoFallidoDevelop,
  limpiarSesionesAbandonadas,
  crearJobComputo,
  cerrarJobComputo,
  registrarJobEnviado,
  obtenerJobsComputoHuerfanos, reclamarJobTerminado,
  obtenerExperimentoCompletoPorId,
  obtenerHipotesisPorId,
  registrarResultado,
  listFilasMemoria,
} from "@/lib/aqr/db";
import { descubrirFuentes } from "./discover";
import { formularHipotesis } from "./hypothesize";
import { disenarExperimento } from "./design";
import { desarrollarSenal } from "./develop";
import { validarResultado } from "./validate";
import { decidirSiguientePaso } from "./decide";
import { aprenderDelCiclo } from "./learning";
import { revisarAntesDeProbar } from "./precheck";
import { asJson } from "@/lib/aqr/json";
import { normalizarFrecuencia } from "./heuristicasFeatures";
import { construirMemoria, variablesPrevias, evaluarTriageExAnte, TRIAGE_UMBRAL_ALTO } from "./memoria";
import { registrarObservaciones } from "./observar";
import { motivoDescarteSinIA, ordenarCola } from "./prefiltro";
import { puntuarFuentes } from "./cola";
import { registrarDiagnosticoModelo } from "./predecirModelo";
import { anotarIntento, anotarFinDeIntento } from "@/lib/aqr/engine/intentos";
import { getComputeProvider } from "@/lib/aqr/compute";
import { getLlmProvider } from "@/lib/aqr/llm";
import { consultarSaldoDeepSeek } from "@/lib/llm/deepseek";

/** Cuántas veces se reintenta un experimento tras un fallo TÉCNICO
 *  (DEVELOP sin código válido, job de cómputo en ERROR, excepción al
 *  enviar/sondear, job huérfano reconciliado) antes de darlo por
 *  INCONCLUSIVE en vez de seguir reintentando para siempre. Antes de
 *  este límite, cualquiera de estos fallos revertía la hipótesis a
 *  DESIGNED sin tope -- si el fallo es estructural (p.ej. un universo
 *  mal definido que siempre produce el mismo error), eso la deja
 *  reintentando el mismo fallo indefinidamente en vez de liberar el
 *  backlog para otras hipótesis. Ver MAX_REINTENTOS_METRICAS_INCOMPLETAS
 *  en validate.js para el caso paralelo de métricas incompletas. */
const MAX_REINTENTOS_TECNICOS = 3;

/** Registra un fallo TÉCNICO (nunca un veredicto sobre la hipótesis) y
 *  decide si vuelve al backlog (DESIGNED, para reintentar con código
 *  regenerado) o si ya se agotaron los reintentos (INCONCLUSIVE). Usado
 *  por los puntos de `correrCiclo`/`reconciliarJobsHuerfanos` que antes
 *  revertían a DESIGNED sin límite. */
async function manejarFalloTecnico({ sessionId, hipotesis, experimento, motivo }) {
  const intentos = experimento?.id ? await registrarIntentoFallidoDevelop(experimento.id) : null;
  if (experimento?.id) {
    await actualizarEstadoExperimento(experimento.id, "PENDIENTE");
    await actualizarCodigoSenal(experimento.id, { codigoSenal: null, desarrolloOk: false });
  }
  if (intentos === null || intentos <= MAX_REINTENTOS_TECNICOS) {
    await actualizarEstadoHipotesis(hipotesis.id, "DESIGNED");
    const contenido = `${hipotesis.codigo}: ${motivo} (fallo técnico, intento ${intentos ?? "?"}/${MAX_REINTENTOS_TECNICOS} -- se reintentará con código regenerado).`;
    await registrarAprendizaje({ sessionId, hypothesisId: hipotesis.id, tipo: "nota", contenido });
    return { agotado: false, intentos, contenido };
  }
  await actualizarEstadoHipotesis(hipotesis.id, "INCONCLUSIVE");
  const contenido = `${hipotesis.codigo}: ${motivo} (se agotaron ${MAX_REINTENTOS_TECNICOS} reintentos técnicos -- clasificada INCONCLUSIVE; re-diseñarla a mano la vuelve a poner en juego).`;
  await registrarAprendizaje({ sessionId, hypothesisId: hipotesis.id, tipo: "nota", contenido });
  return { agotado: true, intentos, contenido };
}

/** Resume, para el prompt de DECIDE, qué pasó DE VERDAD este mismo
 *  ciclo en respuesta a la recomendación que DECIDE dio la vez anterior
 *  -- DISCOVER/HYPOTHESIZE/VALIDATE de este ciclo ya corrieron y están
 *  en `etapas` para cuando esto se llama (DECIDE siempre corre al
 *  final). Sin esto, DECIDE no tenía forma de saber si su propio pedido
 *  se cumplió, se desvió por el paper que encontró DISCOVER, o ni se
 *  intentó -- causaba que oscilara entre un par de direcciones sin
 *  construir sobre lo ya intentado. */
function resumenResultadoParaDecide(etapas) {
  const partes = [];
  if (etapas.discover) {
    partes.push(`DISCOVER: ${etapas.discover.origenSeleccion || etapas.discover.razon || "sin detalle"} (${etapas.discover.encontrados ?? 0} fuentes encontradas)`);
  }
  if (etapas.hypothesize) {
    if (etapas.hypothesize.viable === false) {
      partes.push(`HYPOTHESIZE: ninguna fuente resultó viable -- ${etapas.hypothesize.razon || "sin detalle"}`);
    } else if (etapas.hypothesize.hipotesis) {
      partes.push(`HYPOTHESIZE: formuló ${etapas.hypothesize.hipotesis.codigo} (${etapas.hypothesize.hipotesis.nombre})`);
    }
  }
  if (etapas.validate?.clasificacion) {
    partes.push(`VALIDATE: ${etapas.validate.clasificacion} -- ${(etapas.validate.razon || "").slice(0, 300)}`);
  } else if (etapas.experiment && etapas.experiment.ok === false) {
    partes.push(`EXPERIMENT: no corrió -- ${etapas.experiment.error || etapas.experiment.razon || "sin detalle"}`);
  } else if (etapas.develop?.razon && etapas.develop.real === false) {
    partes.push(`DEVELOP: no corrió -- ${etapas.develop.razon}`);
  } else if (etapas.design && etapas.design.ok === false) {
    // Ej. tope mensual de experimentos: la hipótesis formulada/retomada
    // arriba se queda PROPOSED, sin llegar siquiera a DESIGN -- sin esta
    // rama DECIDE no tenía forma de distinguir esto de un fallo real de
    // la idea (confirmado el 2027-01-01: produjo un resumen que la daba
    // por "en design" cuando en realidad nunca llegó a diseñarse).
    partes.push(`DESIGN: no corrió -- ${etapas.design.razon || "sin detalle"}`);
  }
  return partes.join(" | ") || "(este ciclo no corrió DISCOVER/HYPOTHESIZE antes de llegar a DECIDE -- seguramente retomó algo del backlog o se saltó por límite de tiempo/presupuesto)";
}

/** DEVELOP → EXPERIMENT → VALIDATE para una hipótesis ya DESIGNED
 *  (recién diseñada en este mismo ciclo, o retomada del backlog). Muta
 *  `etapas` directamente y devuelve el costo acumulado de LLM/cómputo,
 *  para que `correrCiclo` lo sume igual venga de donde venga. */
async function correrDevelopExperimentValidate({ sessionId, hipotesis, experimento, etapas, sinTiempoPara }) {
  let costoLlmAcumulado = 0;
  let costoComputeAcumulado = 0;

  // ---------- DEVELOP (solo con proveedor real — generar código de
  // señal para un backtest que nunca va a correr en el mock sería
  // gastar presupuesto de LLM para nada) ----------
  const provider = getComputeProvider();
  let payloadExperimento = experimento.config;
  if (provider.nombre !== "mock") {
    // ---------- Revisión previa: muestra suficiente y no repetida ----------
    const previos = hipotesis.codigo.includes(".v")
      ? [] // una versión hereda el diseño de su padre a propósito
      : (await listConfigsMedidas(hipotesis.id)).map((p) => ({ codigo: p.codigo, config: asJson(p.config) }));
    const configDisenada = asJson(experimento.config);
    const revision = revisarAntesDeProbar({ config: configDisenada, frecuencia: normalizarFrecuencia(configDisenada?.frecuencia), previos });
    if (!experimento.codigo_senal && !revision.ok) {
      const razon = `Pre-screening skipped the backtest: ${revision.motivos.join("; ")}. This is not a verdict on the idea.`;
      await actualizarEstadoHipotesis(hipotesis.id, "INCONCLUSIVE");
      await registrarAprendizaje({ sessionId, hypothesisId: hipotesis.id, tipo: "nota", contenido: `${hipotesis.codigo}: ${razon}` });
      etapas.develop = { ok: true, real: false, razon };
      etapas.experiment = { ok: true, real: false, razon: "Did not run: see pre-screening." };
      return { costoLlmAcumulado, costoComputeAcumulado };
    }

    // ---------- Triage ex-ante (antes de DEVELOP/EXPERIMENT) ----------
    // El Learning Engine real (learning.js) no puede usarse para esto:
    // varias de sus variables (walkforward_bloques_n/n_trades/vol_anualizada)
    // solo existen después de correr el backtest (ver nota en
    // heuristicasFeatures.js). Este triage usa SOLO variablesPrevias()
    // -- lo que ya se sabe apenas DESIGN congela `experimento.config` --
    // contra el histórico real, para evitar gastar DEVELOP (LLM) y
    // EXPERIMENT (cómputo Modal) en combinaciones que la evidencia ya
    // descarta con bastante margen. Es deliberadamente conservador (ver
    // TRIAGE_MIN_MUESTRA/TRIAGE_UMBRAL_ALTO en memoria.js): solo salta
    // con >= 10 casos históricos en la misma combinación y un intervalo
    // de Wilson cuyo extremo MÁS optimista ya es bajo.
    const textoHipotesis = [hipotesis.nombre, hipotesis.descripcion, hipotesis.fundamento].filter(Boolean).join(" ");
    const variablesCandidato = variablesPrevias({ config: experimento.config, textoHipotesis });
    const memoria = construirMemoria(await listFilasMemoria());
    const triage = evaluarTriageExAnte(variablesCandidato, memoria.hipotesis);
    if (triage.recomendacion === "saltar") {
      const razon = `Triage ex-ante: se saltó DEVELOP/EXPERIMENT sin gastar cómputo. La combinación es_trade_level=${triage.combinacion.es_trade_level}/usa_ml_complejo=${triage.combinacion.usa_ml_complejo} tiene ${triage.exitos}/${triage.n} positivas en el histórico (tasa ${(triage.tasa * 100).toFixed(1)}%, extremo alto del intervalo de Wilson ${(triage.altoIntervalo * 100).toFixed(1)}% <= ${(TRIAGE_UMBRAL_ALTO * 100).toFixed(0)}%) -- incluso en el escenario más favorable compatible con el dato, la tasa de éxito parece demasiado baja para justificar el gasto. No es un veredicto sobre la hipótesis (nunca corrió un backtest real): clasificada INCONCLUSIVE, sale del backlog automático. Si se cree que es una excepción real, re-diseñarla a mano (redisenarHipotesisId) la vuelve a poner en juego.`;
      await actualizarEstadoHipotesis(hipotesis.id, "INCONCLUSIVE");
      await registrarAprendizaje({ sessionId, hypothesisId: hipotesis.id, tipo: "nota", contenido: `${hipotesis.codigo}: ${razon}` });
      etapas.develop = { ok: true, real: false, razon };
      etapas.experiment = { ok: true, real: false, razon: "No corrió: triage ex-ante recomendó saltar (ver etapas.develop)." };
      return { costoLlmAcumulado, costoComputeAcumulado };
    }

    // Si ya se gastó buena parte del presupuesto de tiempo del ciclo en
    // DISCOVER/HYPOTHESIZE/DESIGN, no conviene arrancar DEVELOP: entre su
    // propio timeout y el sondeo de EXPERIMENT, podría empujar el total
    // más allá del maxDuration de la función en Vercel, que la mata en
    // seco sin dejar ningún registro limpio (ver limpiarSesionesAbandonadas
    // en db.js -- esto pasó de verdad el 2026-12-28, sesiones #108/#109).
    // No es evidencia de que la hipótesis sea difícil, así que NO cuenta
    // como intento fallido: se deja DESIGNED tal cual, para el backlog.
    if (sinTiempoPara && sinTiempoPara()) {
      etapas.develop = { ok: true, real: false, razon: "Sin tiempo suficiente en este ciclo (presupuesto de tiempo agotado antes de llegar a DEVELOP) -- se reintentará en el próximo ciclo." };
      etapas.experiment = { ok: true, real: false, razon: "No corrió: no hay código de señal (DEVELOP se saltó por tiempo)." };
      return { costoLlmAcumulado, costoComputeAcumulado };
    }
    await actualizarSesion(sessionId, { etapa_actual: "DEVELOP" });
    if (experimento.codigo_senal && experimento.desarrollo_ok) {
      // Ya hay código de señal que el sandbox aceptó en un intento anterior
      // de este mismo experimento (p.ej. un reintento tras un fallo técnico
      // en EXPERIMENT, o una mejora de precisión en el propio backtest) --
      // no tiene sentido pedirle al LLM que regenere código desde cero,
      // ni es correcto hacerlo: eso cambiaría dos cosas a la vez (la señal
      // Y el motor de prueba) en vez de aislar la que de verdad cambió.
      etapas.develop = { ok: true, real: false, razon: "Reutilizado el código de señal ya generado y aceptado por el sandbox en un intento anterior." };
      const numeroPruebaDsr = (await contarPruebasParaDsr()) + 1;
      payloadExperimento = {
        ...experimento.config, codigo_senal: experimento.codigo_senal,
        codigo_comparacion: experimento.codigo_comparacion || null, n_pruebas_dsr: numeroPruebaDsr,
      };
      await actualizarEstadoHipotesis(hipotesis.id, "EXPERIMENTAL");
    } else {
      const develop = await desarrollarSenal({ hipotesis, experimento });
      costoLlmAcumulado += develop.costoUsd || 0;
      etapas.develop = { ok: develop.ok, real: true, error: develop.error, notas: develop.notas };
      if (develop.ok) {
        const numeroPruebaDsr = (await contarPruebasParaDsr()) + 1;
        payloadExperimento = {
          ...experimento.config, codigo_senal: develop.codigo,
          codigo_comparacion: develop.codigoComparacion || null, n_pruebas_dsr: numeroPruebaDsr,
        };
        await actualizarEstadoHipotesis(hipotesis.id, "EXPERIMENTAL");
      }
    }
  }

  // ---------- EXPERIMENT (Compute Provider Interface) ----------
  await actualizarSesion(sessionId, { etapa_actual: "EXPERIMENT" });
  await actualizarEstadoExperimento(experimento.id, "CORRIENDO");

  if (provider.nombre !== "mock" && !etapas.develop?.ok) {
    // DEVELOP falló -- no tiene sentido mandar un job sin código de
    // señal real, y nunca se corre la plantilla genérica vieja a
    // escondidas. Esto es un fallo técnico (p.ej. límite de tokens),
    // NO evidencia sobre la hipótesis -- se reintenta con código
    // regenerado hasta MAX_REINTENTOS_TECNICOS veces antes de darla por
    // INCONCLUSIVE (ver manejarFalloTecnico).
    await anotarIntento({ hipotesis, experimento, errorDevelop: etapas.develop?.error || "sin detalle" });
    const fallo = await manejarFalloTecnico({
      sessionId, hipotesis, experimento,
      motivo: `DEVELOP no produjo código de señal válido -- ${etapas.develop?.error || "sin detalle"}`,
    });
    etapas.experiment = { ok: false, real: true, proveedor: provider.nombre, error: fallo.contenido };
    return { costoLlmAcumulado, costoComputeAcumulado };
  }

  const job = await crearJobComputo({ sessionId, tipo: "backtest", proveedor: provider.nombre });
  if (provider.nombre !== "mock") await anotarIntento({ hipotesis, experimento, codigoSenal: payloadExperimento.codigo_senal });
  const inicioJob = Date.now();
  try {
    const envio = await provider.submitJob({ tipo: "backtest", payload: payloadExperimento });
    if (provider.nombre !== "mock") {
      // Se guarda el jobId del proveedor ANTES de sondear -- si este job
      // sigue corriendo más allá de la ventana de sondeo y falla después
      // (ej. timeout de Modal), reconciliarJobsHuerfanos() necesita este
      // jobId para poder volver a consultarlo en un ciclo futuro.
      await registrarJobEnviado(job.id, { experimentId: experimento.id, jobIdProveedor: envio.jobId });
    }
    // El mock resuelve al instante; un job real (Modal) corre async —
    // se sondea con límite de tiempo en vez de asumir que ya terminó
    // (lo contrario marcaría como ERROR un job que solo sigue corriendo).
    let estado = await provider.getJobStatus(envio.jobId);
    const limiteSondeoMs = 90_000;
    while (estado.estado === "CORRIENDO" && Date.now() - inicioJob < limiteSondeoMs) {
      await new Promise((r) => setTimeout(r, 3000));
      estado = await provider.getJobStatus(envio.jobId);
    }
    const duracionMs = Date.now() - inicioJob;
    const costoJob = estado.costoUsd || 0;
    costoComputeAcumulado += costoJob;
    await cerrarJobComputo(job.id, { estado: estado.estado, duracionMs, costoUsd: costoJob, error: estado.error });

    if (estado.estado === "CORRIENDO") {
      // Se agotó el sondeo pero el job sigue vivo en el proveedor —
      // no es un error, solo no terminó a tiempo para este ciclo.
      etapas.experiment = {
        ok: true, real: provider.nombre !== "mock", simulado: provider.nombre === "mock",
        proveedor: provider.nombre, pendiente: true,
        nota: `El job (${envio.jobId}) seguía corriendo tras ${Math.round(limiteSondeoMs / 1000)}s de sondeo — no se forzó un resultado.`,
      };
    } else {
      const resultado = await registrarResultado({
        experimentId: experimento.id,
        metricas: estado.resultado?.metricas ?? null,
        series: estado.resultado?.series,
        veredicto: estado.resultado?.nota || (provider.nombre === "mock" ? "SIMULADO — ver nota" : null),
        proveedor: provider.nombre,
      });
      if (provider.nombre !== "mock") {
        await anotarFinDeIntento({ experimentId: experimento.id, resultado, error: estado.error });
      }
      await actualizarEstadoExperimento(experimento.id, estado.estado === "COMPLETADO" ? "COMPLETADO" : "PENDIENTE");
      etapas.experiment = {
        ok: true, real: provider.nombre !== "mock", simulado: provider.nombre === "mock",
        proveedor: provider.nombre, advertencia: provider.advertencia, resultado,
      };

      // ---------- VALIDATE (determinista, solo sobre resultados
      // reales -- nunca sobre el mock) ----------
      if (provider.nombre !== "mock") {
        await actualizarSesion(sessionId, { etapa_actual: "VALIDATE" });
        if (estado.estado === "COMPLETADO" && resultado?.metricas) {
          // Diagnóstico del Learning Engine (2026-12-30): SOLO si ya existe
          // un CANDIDATO con modelo guardado -- nunca gatea ni cambia nada
          // de VALIDATE, solo deja un dato para medir calibración con el
          // tiempo (¿el modelo tiende a acertar la clasificación real?).
          // Un error aquí se reporta pero jamás interrumpe el ciclo real.
          try {
            const textoHipotesis = [hipotesis.nombre, hipotesis.descripcion, hipotesis.fundamento].filter(Boolean).join(" ");
            const diagnostico = await registrarDiagnosticoModelo({
              experimentId: experimento.id, config: experimento.config, metricas: resultado.metricas, textoHipotesis,
            });
            etapas.learningDiagnostico = diagnostico;
          } catch (err) {
            etapas.learningDiagnostico = { ok: false, razon: err.message || String(err) };
          }

          const validacion = await validarResultado({ hipotesis, experimento, resultado });
          etapas.validate = { ok: true, real: true, ...validacion };
          // Cierra el loop que alimenta a DECIDE: hasta este cambio, SOLO los
          // fallos técnicos de DEVELOP/EXPERIMENT se registraban como
          // aprendizaje (ver los registrarAprendizaje de más abajo) -- un
          // resultado real (VALIDATED/REJECTED/MIXED/INCONCLUSIVE) nunca
          // dejaba rastro en la bitácora. Como DECIDE solo ve los últimos 5
          // aprendizajes (ver resumenEstado.ultimos_aprendizajes), una
          // hipótesis que fallara 2 veces en DEVELOP y luego SÍ corriera bien
          // a la 3ra (visto en vivo con AQR-030: 2 "no devolvió DataFrame de
          // pesos" seguidos de un backtest real, REJECTED con evidencia)
          // seguía apareciendo ante DECIDE como un fallo técnico sin resolver
          // -- y DECIDE, sin forma de saber que ya se resolvió y se clasificó,
          // recomendaba "arreglarla" ciclo tras ciclo aunque ya estuviera
          // cerrada. Registrar el resultado final, siempre que haya uno real,
          // le da a DECIDE la última palabra sobre cada hipótesis en vez de
          // solo su peor momento.
          const tipoAprendizaje = validacion.clasificacion === "VALIDATED" ? "hallazgo_positivo"
            : validacion.clasificacion === "REJECTED" ? "hallazgo_negativo"
            : "nota";
          await registrarAprendizaje({
            sessionId, hypothesisId: hipotesis.id, tipo: tipoAprendizaje,
            contenido: `${hipotesis.codigo}: resultado real de EXPERIMENT/VALIDATE -- clasificación ${validacion.clasificacion}. ${(validacion.razon || "").slice(0, 500)}`,
          });
        } else if (estado.estado === "COMPLETADO") {
          // El job terminó pero sin métricas (código rechazado por el sandbox,
          // datos insuficientes, excepción al ejecutar la señal, etc.) -- es
          // un fallo técnico de la etapa EXPERIMENT, no un veredicto sobre la
          // hipótesis: nunca corrió un backtest real que clasificar. Se
          // reintenta con código regenerado hasta MAX_REINTENTOS_TECNICOS
          // veces (ver manejarFalloTecnico) antes de darla por INCONCLUSIVE.
          //
          // `desarrollo_ok=true` se guardó en DEVELOP solo porque el código
          // pasó su chequeo local de texto -- nunca llegó a probarse de
          // verdad contra datos reales. Si de todos modos EXPERIMENT no
          // produjo métricas, ese código quedó sin confirmar que funcione, y
          // reciclarlo en el próximo intento repetiría el mismo fallo para
          // siempre (visto en vivo con AQR-002: "Array conditional must be
          // same shape as self"). Se invalida para forzar que DEVELOP
          // regenere desde cero la próxima vez.
          //
          // Antes de invalidar el código, lo guardamos en la bitácora de
          // aprendizajes -- si no, se pierde para siempre (codigo_senal
          // queda NULL) y el próximo diagnóstico de este mismo fallo
          // técnico se hace a ciegas, sin poder ver qué escribió DEVELOP.
          await registrarAprendizaje({
            sessionId, hypothesisId: hipotesis.id, tipo: "nota",
            contenido: `${hipotesis.codigo}: fallo técnico en EXPERIMENT (sin métricas) -- ${resultado?.veredicto || "sin detalle"}.\n\nCódigo de señal que falló:\n${payloadExperimento.codigo_senal || "(no disponible)"}`,
          });
          const fallo = await manejarFalloTecnico({
            sessionId, hipotesis, experimento,
            motivo: `El backtest no produjo métricas -- ${resultado?.veredicto || "sin detalle"}`,
          });
          etapas.validate = { ok: true, real: true, clasificacion: fallo.agotado ? "INCONCLUSIVE" : null, razon: fallo.contenido };
        } else {
          // El job de cómputo falló al correr (no al generar código) --
          // sigue siendo un fallo técnico (contenedor, datos, timeout),
          // no evidencia sobre la hipótesis: se reintenta hasta
          // MAX_REINTENTOS_TECNICOS veces antes de darla por INCONCLUSIVE,
          // nunca sin un backtest que de verdad haya terminado.
          const fallo = await manejarFalloTecnico({
            sessionId, hipotesis, experimento,
            motivo: "El job de cómputo terminó en ERROR",
          });
          etapas.validate = { ok: true, real: true, clasificacion: fallo.agotado ? "INCONCLUSIVE" : null, razon: fallo.contenido };
        }
      }
    }
  } catch (err) {
    await cerrarJobComputo(job.id, { estado: "ERROR", error: err.message || String(err) });
    if (provider.nombre !== "mock") await anotarFinDeIntento({ experimentId: experimento.id, error: err.message || String(err) });
    await actualizarEstadoExperimento(experimento.id, "PENDIENTE");
    if (provider.nombre !== "mock") {
      await manejarFalloTecnico({
        sessionId, hipotesis, experimento,
        motivo: `Excepción al enviar/sondear el job de cómputo -- ${err.message || String(err)}`,
      });
    }
    etapas.experiment = { ok: false, error: err.message || String(err) };
  }

  return { costoLlmAcumulado, costoComputeAcumulado };
}

/** DESIGN (respetando el límite de experimentos/mes) → DEVELOP →
 *  EXPERIMENT → VALIDATE, para una hipótesis ya PROPOSED (viable),
 *  venga de HYPOTHESIZE en este mismo ciclo o retomada del backlog.
 *  Muta `etapas` y devuelve el costo acumulado, igual que
 *  `correrDevelopExperimentValidate`. */
async function correrDesignDevelopExperimentValidate({ sessionId, hipotesis, etapas, config, sinTiempoPara }) {
  let costoLlmAcumulado = 0;
  let costoComputeAcumulado = 0;

  await actualizarSesion(sessionId, { etapa_actual: "DESIGN" });
  const experimentosDelMes = await contarExperimentosDelMes();
  if (experimentosDelMes >= (config?.limite_experimentos_mes ?? Infinity)) {
    etapas.design = { ok: false, real: false, razon: `Límite de ${config.limite_experimentos_mes} experimentos/mes alcanzado.` };
    return { costoLlmAcumulado, costoComputeAcumulado };
  }
  // Mismo principio que el chequeo de tiempo antes de DEVELOP: si ya no
  // alcanza el presupuesto de tiempo del ciclo, mejor no arrancar DESIGN
  // (otra llamada a LLM) que arriesgar que la función muera en seco.
  if (sinTiempoPara && sinTiempoPara()) {
    etapas.design = { ok: false, real: false, razon: "Sin tiempo suficiente en este ciclo (presupuesto de tiempo agotado antes de llegar a DESIGN) -- se reintentará en el próximo ciclo." };
    return { costoLlmAcumulado, costoComputeAcumulado };
  }

  const hipotesisPasadas = await obtenerResumenHipotesisPasadas(40);
  const design = await disenarExperimento({ hipotesis, hipotesisPasadas });
  costoLlmAcumulado += design.costoUsd || 0;
  etapas.design = { ok: design.ok, real: true, error: design.error, experimento: design.experimento };

  if (design.ok) {
    const resultadoEtapas = await correrDevelopExperimentValidate({
      sessionId, hipotesis, experimento: design.experimento, etapas, sinTiempoPara,
    });
    costoLlmAcumulado += resultadoEtapas.costoLlmAcumulado;
    costoComputeAcumulado += resultadoEtapas.costoComputeAcumulado;
  }

  return { costoLlmAcumulado, costoComputeAcumulado };
}

/** Corre un ciclo completo. Devuelve un reporte de qué pasó en cada
 *  etapa (incluida la que no corrió, y por qué) — para que el Control
 *  Center y el log muestren exactamente qué fue real, simulado o
 *  pendiente, nunca una pantalla en blanco ni un dato inventado.
 *
 *  Antes de generar una hipótesis nueva, vacía el backlog: si ya hay
 *  una hipótesis DESIGNED esperando su backtest (de un ciclo anterior,
 *  de antes de que existiera DEVELOP/VALIDATE, o simplemente porque el
 *  presupuesto no alcanzó), la retoma en vez de dejarla acumulándose
 *  sin nunca correr EXPERIMENT. */
/** Autocuración (2026-12-28): resuelve jobs reales que quedaron CORRIENDO
 *  en la DB más allá de la ventana de sondeo de un ciclo anterior y cuya
 *  hipótesis quedó huérfana en EXPERIMENTAL (visto en vivo con AQR-024:
 *  un timeout de Modal a los 900s llegó mucho después de que el ciclo que
 *  lo lanzó ya había devuelto "pendiente" y terminado). Se corre al
 *  principio de cada ciclo nuevo, igual que limpiarSesionesAbandonadas(),
 *  para que ninguna hipótesis necesite una intervención manual
 *  (equivalente a lo que la acción admin cerrarJobPendienteId ya hacía a
 *  mano) para volver al backlog. */
export async function reconciliarJobsHuerfanos({ sessionId = null } = {}) {
  const huerfanos = await obtenerJobsComputoHuerfanos(sessionId);
  if (!huerfanos.length) return { revisados: 0 };
  const provider = getComputeProvider();
  let revisados = 0;
  for (const job of huerfanos) {
    if (job.hipotesis_estado !== "EXPERIMENTAL") {
      // La hipótesis ya se resolvió por otro camino (un intento posterior
      // corrió y cerró el ciclo) mientras este job viejo seguía marcado
      // CORRIENDO -- sin esto, la fila se queda huérfana para siempre y
      // vuelve a aparecer en cada barrido futuro (visto en vivo: AQR-037,
      // AQR-002 x2, AQR-040). No representa una corrida perdida (la
      // hipótesis sí tiene un resultado real en otro experimento), solo
      // hace falta cerrar esta fila vieja para que deje de contar como
      // huérfana.
      await cerrarJobComputo(job.job_interno_id, {
        estado: "ERROR", costoUsd: 0,
        error: `Job obsoleto: la hipótesis ${job.hipotesis_codigo} avanzó a '${job.hipotesis_estado}' por otro experimento mientras este job seguía pendiente de sondeo. Cerrado automáticamente, sin reintento (no es una corrida perdida).`,
      });
      continue;
    }
    const estado = await provider.getJobStatus(job.job_id_proveedor);
    if (estado.estado === "CORRIENDO") continue; // de verdad sigue corriendo, nada que hacer
    if (!(await reclamarJobTerminado(job.job_interno_id, { estado: estado.estado, costoUsd: estado.costoUsd || 0, error: estado.error }))) continue;
    revisados += 1;
    const experimento = await obtenerExperimentoCompletoPorId(job.experiment_id);
    const hipotesis = await obtenerHipotesisPorId(job.hypothesis_id);
    if (estado.estado !== "COMPLETADO") {
      await anotarFinDeIntento({ experimentId: experimento.id, error: estado.error || "El job de cómputo terminó en ERROR." });
      await manejarFalloTecnico({
        sessionId: null, hipotesis, experimento,
        motivo: `Job huérfano reconciliado automáticamente -- terminó en ERROR después de que el ciclo que lo lanzó ya había seguido de largo: ${estado.error || "sin detalle"}`,
      });
      continue;
    }
    const resultado = await registrarResultado({
      experimentId: experimento.id, metricas: estado.resultado?.metricas ?? null, series: estado.resultado?.series,
      veredicto: estado.resultado?.nota || null, proveedor: provider.nombre,
    });
    await anotarFinDeIntento({ experimentId: experimento.id, resultado });
    if (!resultado.metricas) {
      await manejarFalloTecnico({
        sessionId: null, hipotesis, experimento,
        motivo: `Job huérfano reconciliado automáticamente -- terminó sin métricas: ${resultado.veredicto || "sin detalle"}`,
      });
      continue;
    }
    await actualizarEstadoExperimento(experimento.id, "COMPLETADO");
    try {
      const textoHipotesisHuerfano = [hipotesis.nombre, hipotesis.descripcion, hipotesis.fundamento].filter(Boolean).join(" ");
      await registrarDiagnosticoModelo({
        experimentId: experimento.id, config: experimento.config, metricas: resultado.metricas, textoHipotesis: textoHipotesisHuerfano,
      });
    } catch { /* diagnóstico opcional -- nunca debe tumbar la reconciliación real */ }
    const validacionHuerfano = await validarResultado({ hipotesis, experimento, resultado });
    // Mismo cierre de loop que en correrDevelopExperimentValidate: un
    // resultado real debe quedar en la bitácora de aprendizajes, no solo
    // los fallos técnicos previos de este mismo experimento.
    const tipoAprendizajeHuerfano = validacionHuerfano.clasificacion === "VALIDATED" ? "hallazgo_positivo"
      : validacionHuerfano.clasificacion === "REJECTED" ? "hallazgo_negativo"
      : "nota";
    await registrarAprendizaje({
      sessionId: null, hypothesisId: hipotesis.id, tipo: tipoAprendizajeHuerfano,
      contenido: `${hipotesis.codigo}: resultado real de EXPERIMENT/VALIDATE (job huérfano reconciliado) -- clasificación ${validacionHuerfano.clasificacion}. ${(validacionHuerfano.razon || "").slice(0, 500)}`,
    });
  }
  return { revisados };
}

export async function correrCiclo({ disparadoPor = "manual", dominioForzado = null, hipotesisForzadaCodigo = null } = {}) {
  const config = await getControlSettings();
  const etapas = {};

  if (config?.pausado) {
    return { ok: false, saltado: true, razon: "La investigación autónoma está pausada en el Control Center.", etapas };
  }

  const consumoMes = await getConsumoMes();

  // Único chequeo de saldo real posible de antemano: DeepSeek sí expone
  // cuánto queda de verdad en la cuenta. Si el proveedor activo es otro
  // (o la consulta falla por lo que sea), no se inventa un bloqueo --
  // se deja correr y, si de verdad no hay saldo, la llamada a la API
  // fallará con saldoAgotado y el ciclo se corta ahí (ver más abajo).
  const proveedorLlm = getLlmProvider();
  let saldoDeepSeek = null;
  if (proveedorLlm.nombre === "deepseek") {
    saldoDeepSeek = await consultarSaldoDeepSeek();
    if (saldoDeepSeek && (!saldoDeepSeek.disponible || saldoDeepSeek.saldoUsd <= 0.01)) {
      return {
        ok: false, saltado: true,
        razon: `Saldo real de DeepSeek agotado (queda $${saldoDeepSeek.saldoUsd.toFixed(2)} en la cuenta) -- recarga en platform.deepseek.com para seguir.`,
        etapas,
      };
    }
  }

  // Barre sesiones EN_CURSO abandonadas por un ciclo anterior que
  // Vercel mató al llegar a maxDuration (ver abajo) -- no es gasto
  // ni retraso, solo una fila vieja que nunca se cerró. Ver
  // limpiarSesionesAbandonadas() en db.js.
  await limpiarSesionesAbandonadas();
  await reconciliarJobsHuerfanos();

  const sessionId = await crearSesion(disparadoPor);
  let costoLlmAcumulado = 0;
  let costoComputeAcumulado = 0;

  // Presupuesto de tiempo del ciclo (2026-12-28, tras el 504 en vivo de
  // las sesiones #108/#109): la ruta /api/aqr/ciclo tiene maxDuration=290s
  // en Vercel. Antes, nada en el código sabía cuánto tiempo llevaba
  // corriendo -- DISCOVER+HYPOTHESIZE (hasta 3 intentos) +DESIGN+DEVELOP
  // podían sumar, en el peor caso, muchísimo más que eso, y cuando pasaba
  // Vercel mataba la función en seco: sin catch, sin finally, la sesión
  // quedaba EN_CURSO para siempre y no había ningún registro de qué
  // falló. LIMITE_TRABAJO_MS es un corte conservador para no arrancar
  // una etapa más (HYPOTHESIZE de la próxima fuente, DESIGN, DEVELOP) si
  // ya no queda margen razonable para que termine y para que DECIDE y el
  // cierre de la sesión sigan corriendo después -- un corte así no es
  // evidencia de que la hipótesis sea difícil, así que nunca cuenta como
  // intento fallido, solo dice "se reintentará en el próximo ciclo".
  const inicioCiclo = Date.now();
  const LIMITE_TRABAJO_MS = 140_000;
  const sinTiempoPara = () => Date.now() - inicioCiclo > LIMITE_TRABAJO_MS;

  try {
    // Un hipotesisForzadaCodigo es un pedido explícito de reintentar
    // justo esa hipótesis (ej. AQR-020), saltando el orden que el
    // backlog elegiría por su cuenta (que ahora la deprioriza frente a
    // otras con menos intentos fallidos -- ver intentos_develop_fallidos
    // en db.js). Un dominioForzado es una instrucción explícita de a
    // dónde ir en DISCOVER -- ambos se respetan por encima del backlog
    // normal. La hipótesis en backlog queda tal cual, pendiente, para
    // retomarse en un ciclo sin ninguno de los dos.
    const pendiente = hipotesisForzadaCodigo
      ? await obtenerHipotesisDesignedPorCodigo(hipotesisForzadaCodigo)
      : (dominioForzado ? null : await obtenerHipotesisDesignedPendiente());

    // Si se pidió forzar un código y no está en DESIGNED, puede estar un
    // paso antes (PROPOSED, recién creada -- ej. vía proponerHipotesisManual
    // -- y nunca llegó a DESIGN): se intenta ahí antes de declarar error,
    // para poder forzar una hipótesis manual de punta a punta sin esperar a
    // que el backlog normal la alcance (que la pospone detrás de cualquier
    // DESIGNED pendiente con menos intentos fallidos).
    const pendienteProposedForzada = hipotesisForzadaCodigo && !pendiente
      ? await obtenerHipotesisProposedPorCodigo(hipotesisForzadaCodigo)
      : null;

    if (hipotesisForzadaCodigo && !pendiente && !pendienteProposedForzada) {
      await actualizarSesion(sessionId, {
        estado: "ERROR", notas: `Se pidió forzar ${hipotesisForzadaCodigo} pero no existe o no está en estado DESIGNED/PROPOSED.`,
        finished_at: new Date().toISOString(),
      });
      return { ok: false, sessionId, error: `No existe una hipótesis DESIGNED o PROPOSED con código ${hipotesisForzadaCodigo}.`, etapas };
    }

    if (pendiente) {
      // ---------- Backlog: ya hay una hipótesis DESIGNED esperando su
      // backtest -- se retoma en vez de generar una hipótesis nueva
      // (nunca se deja crecer el backlog sin probar nada). ----------
      etapas.discover = { ok: true, real: false, razon: `Se saltó DISCOVER -- hay una hipótesis en backlog (${pendiente.hipotesis.codigo}) pendiente de backtest${hipotesisForzadaCodigo ? ", forzada explícitamente" : ""}.` };
      etapas.hypothesize = { ok: true, real: false, viable: true, razon: "Retomada del backlog (ya estaba DESIGNED).", hipotesis: pendiente.hipotesis };
      etapas.design = { ok: true, real: false, razon: "Diseño ya existente, reutilizado del backlog.", experimento: pendiente.experimento };

      const resultadoEtapas = await correrDevelopExperimentValidate({
        sessionId, hipotesis: pendiente.hipotesis, experimento: pendiente.experimento, etapas, sinTiempoPara,
      });
      costoLlmAcumulado += resultadoEtapas.costoLlmAcumulado;
      costoComputeAcumulado += resultadoEtapas.costoComputeAcumulado;
    } else if (pendienteProposedForzada) {
      // ---------- Forzada explícitamente por código, todavía en PROPOSED
      // (nunca llegó a DESIGN) -- mismo tratamiento que el backlog normal
      // de PROPOSED, saltándose el orden. ----------
      etapas.discover = { ok: true, real: false, razon: `Se saltó DISCOVER -- hipótesis ${pendienteProposedForzada.codigo} forzada explícitamente (propuesta pero nunca diseñada).` };
      etapas.hypothesize = { ok: true, real: false, viable: true, razon: "Forzada explícitamente (ya estaba PROPOSED, nunca llegó a DESIGN).", hipotesis: pendienteProposedForzada };

      const resultadoEtapas = await correrDesignDevelopExperimentValidate({
        sessionId, hipotesis: pendienteProposedForzada, etapas, config, sinTiempoPara,
      });
      costoLlmAcumulado += resultadoEtapas.costoLlmAcumulado;
      costoComputeAcumulado += resultadoEtapas.costoComputeAcumulado;
    } else {
      const pendienteProposed = dominioForzado ? null : await obtenerHipotesisProposedPendiente();

      if (pendienteProposed) {
        // ---------- Backlog, una etapa antes: hay una hipótesis ya
        // PROPOSED (viable) que nunca llegó a DESIGN -- se retoma en
        // vez de generar una hipótesis nueva, mismo principio que el
        // backlog de DESIGNED de arriba. ----------
        etapas.discover = { ok: true, real: false, razon: `Se saltó DISCOVER -- hay una hipótesis en backlog (${pendienteProposed.codigo}) propuesta pero nunca diseñada.` };
        etapas.hypothesize = { ok: true, real: false, viable: true, razon: "Retomada del backlog (ya estaba PROPOSED, nunca llegó a DESIGN).", hipotesis: pendienteProposed };

        const resultadoEtapas = await correrDesignDevelopExperimentValidate({
          sessionId, hipotesis: pendienteProposed, etapas, config, sinTiempoPara,
        });
        costoLlmAcumulado += resultadoEtapas.costoLlmAcumulado;
        costoComputeAcumulado += resultadoEtapas.costoComputeAcumulado;
      } else {
        // ---------- DISCOVER ----------
        await actualizarSesion(sessionId, { etapa_actual: "DISCOVER" });
        const existentes = await listResearchSourceUrls();
        // Antes de DISCOVER, para que las recién registradas no salgan aquí.
        const atrasadas = await listFuentesPendientes();
        // Cierra el ciclo DECIDE -> DISCOVER: antes la recomendación de
        // DECIDE solo quedaba registrada para lectura humana (bitácora),
        // sin influir en qué se investigaba después. Ahora sesga la
        // elección de dominio (si el texto nombra uno reconocible) y se
        // pasa también a HYPOTHESIZE como contexto explícito -- nunca
        // fuerza ciegamente, solo orienta (ver discover.js/hypothesize.js).
        const [ultimaDecisionRaw] = await listResearchDecisions(1);
        const ultimaDecision = ultimaDecisionRaw || null;
        const discover = await descubrirFuentes({ sessionId, maxResultados: 12, existentes, dominioForzado, ultimaDecision });
        costoLlmAcumulado += discover.costoLlmUsd || 0;
        etapas.discover = { ok: true, real: true, ...discover };

        // Las obvias se descartan sin gastar en el LLM; quedan marcadas como
        // revisadas, con su motivo.
        const filtradas = [];
        const revisables = async (lista) => {
          const quedan = [];
          for (const fuente of lista) {
            const motivo = motivoDescarteSinIA(fuente);
            if (!motivo) { quedan.push(fuente); continue; }
            await registrarVeredictoFuente(fuente.id, { viable: false, razon: `Filtro sin IA: ${motivo}.` });
            filtradas.push({ fuente: fuente.titulo, razon: motivo });
          }
          return quedan;
        };
        // Cola: se puntúan de una vez las que no tienen puntaje (primero las
        // recién halladas) y se intentan las mejores. Si la llamada falla, se
        // sigue sin puntaje.
        const enCola = [...await revisables(discover.insertadas), ...await revisables(atrasadas)];
        const sinPuntaje = enCola.filter((f) => f.puntaje == null && !f.licencia?.startsWith("Buzón")).slice(0, 25);
        if (sinPuntaje.length > 0 && !sinTiempoPara()) {
          const cola = await puntuarFuentes(sinPuntaje);
          costoLlmAcumulado += cola.costoUsd;
          await guardarPuntajesFuentes(cola.puntajes);
          for (const p of cola.puntajes) Object.assign(enCola.find((f) => f.id === p.id), p);
          etapas.discover.cola = { puntuadas: cola.puntajes.length, error: cola.error };
        }
        const candidatas = ordenarCola(enCola, await listFamiliasRecientes());

        if (discover.insertadas.length === 0) {
          await registrarAprendizaje({
            sessionId, tipo: "nota",
            contenido: `DISCOVER (dominio ${discover.dominio}) no encontró fuentes nuevas que no estuvieran ya registradas.`,
          });
        }
        if (candidatas.length === 0) {
          etapas.hypothesize = { ok: true, real: false, filtradas, razon: "No hubo fuente por evaluar (ni nueva ni pendiente)." };
        } else {
          // ---------- HYPOTHESIZE (sobre cada fuente nueva, en orden,
          // hasta encontrar una viable) ----------
          // Antes solo se intentaba discover.insertadas[0]: si esa fuente
          // no era viable (p.ej. pedía datos que AQR no tiene), el ciclo
          // entero terminaba sin ninguna hipótesis nueva, aunque hubiera
          // 2-4 fuentes más sin probar en la misma respuesta de DISCOVER.
          // Tope de 3 intentos por ciclo (no las 5 completas) para no
          // disparar el gasto de LLM cuando varias seguidas no sirven.
          await actualizarSesion(sessionId, { etapa_actual: "HYPOTHESIZE" });
          const intentos = [];
          let hipotesisViable = null;
          const hipotesisPasadas = await obtenerResumenHipotesisPasadas();
          for (const fuente of candidatas.slice(0, 3)) {
            if (sinTiempoPara()) {
              intentos.push({ fuente: fuente.titulo, ok: true, viable: false, razon: "Sin tiempo suficiente en este ciclo para seguir probando fuentes -- se reintentará en el próximo ciclo." });
              break;
            }
            const conteoHipotesis = await contarHipotesisPorEstado();
            const totalHipotesis = Object.values(conteoHipotesis).reduce((a, b) => a + b, 0);
            const hyp = await formularHipotesis({ sessionId, fuente, siguienteNumero: totalHipotesis + 1, hipotesisPasadas, ultimaDecision });
            costoLlmAcumulado += hyp.costoUsd || 0;
            intentos.push({ fuente: fuente.titulo, puntaje: fuente.puntaje, ok: hyp.ok, viable: hyp.viable, razon: hyp.razon, error: hyp.error });
            // Se guarda el veredicto SOLO cuando HYPOTHESIZE de verdad
            // respondió algo interpretable (hyp.ok) -- un error de API o
            // de parseo no es un veredicto sobre la fuente, es un fallo
            // técnico (ver registrarVeredictoFuente en db.js), y la
            // fuente debe seguir disponible para reintentarse. Agregado
            // 2026-12-29 a pedido del usuario: ese veredicto, viable o
            // no, es lo que permite publicar después TODOS los papers
            // revisados -- no solo los que terminaron en hipótesis.
            if (hyp.ok) {
              await registrarVeredictoFuente(fuente.id, { viable: Boolean(hyp.viable), razon: hyp.viable ? null : hyp.razon });
            }
            if (hyp.ok && hyp.viable) {
              hipotesisViable = hyp.hipotesis;
              break;
            }
            if (hyp.ok && !hyp.viable) {
              await registrarAprendizaje({
                sessionId, tipo: "nota",
                contenido: `Fuente "${fuente.titulo}" no derivó en hipótesis testeable: ${hyp.razon}`,
              });
            }
          }
          etapas.hypothesize = {
            ok: true, real: true, viable: Boolean(hipotesisViable),
            intentos, filtradas, hipotesis: hipotesisViable || undefined,
            razon: hipotesisViable ? "Viable." : `Ninguna de las ${intentos.length} fuentes probadas derivó en una hipótesis testeable.`,
          };

          if (hipotesisViable) {
            const resultadoEtapas = await correrDesignDevelopExperimentValidate({
              sessionId, hipotesis: hipotesisViable, etapas, config, sinTiempoPara,
            });
            costoLlmAcumulado += resultadoEtapas.costoLlmAcumulado;
            costoComputeAcumulado += resultadoEtapas.costoComputeAcumulado;
          }
        }
      }
    }

    // ---------- DECIDE ----------
    await actualizarSesion(sessionId, { etapa_actual: "DECIDE" });
    const resumenEstado = {
      hipotesis_por_estado: await contarHipotesisPorEstado(),
      consumo_mes_usd: consumoMes + costoLlmAcumulado + costoComputeAcumulado,
      // Ya no hay presupuesto mensual inventado -- el dato real que importa
      // es cuánto queda de verdad en la cuenta del proveedor LLM activo
      // (solo se conoce para DeepSeek, que expone un endpoint de saldo).
      proveedor_llm: proveedorLlm.nombre,
      saldo_real_proveedor_usd: saldoDeepSeek?.saldoUsd ?? null,
      ultimos_aprendizajes: (await listLearningRecords(5)).map((l) => l.contenido),
      // Cierra el loop que faltaba (sesión 2027-01-01): sin esto, DECIDE
      // razonaba cada ciclo desde cero, sin saber si SU PROPIA
      // recomendación anterior (la que orientó el DISCOVER/HYPOTHESIZE de
      // ESTE mismo ciclo, ya resueltos arriba en `etapas`) de verdad se
      // cumplió, se desvió por el paper que encontró DISCOVER, o ni se
      // intentó -- causaba que oscilara entre un par de direcciones sin
      // construir sobre lo ya intentado.
      resultado_de_tu_ultima_recomendacion: resumenResultadoParaDecide(etapas),
    };
    const dec = await decidirSiguientePaso({ sessionId, resumenEstado });
    costoLlmAcumulado += dec.costoUsd || 0;
    etapas.decide = { ok: dec.ok, real: true, error: dec.error, decision: dec.decision, version: dec.version, extension: dec.extension, observacion: dec.observacion };

    // ---------- LEARN ----------
    await actualizarSesion(sessionId, { etapa_actual: "LEARN" });
    etapas.learn = await aprenderDelCiclo({ puedeEntrenar: !sinTiempoPara() });

    // Observación: anotar señales de las hipótesis en seguimiento. Un fallo
    // aquí no tira el ciclo.
    try {
      etapas.observacion = await registrarObservaciones({ sessionId, segundosUsados: () => (Date.now() - inicioCiclo) / 1000 });
    } catch (err) {
      etapas.observacion = { ok: false, error: err.message || String(err) };
    }

    await actualizarSesion(sessionId, {
      estado: "COMPLETADO",
      etapa_actual: "COMPLETADO",
      incrementoCostoLlm: costoLlmAcumulado,
      incrementoCostoCompute: costoComputeAcumulado,
      finished_at: new Date().toISOString(),
    });

    return { ok: true, sessionId, etapas };
  } catch (err) {
    await actualizarSesion(sessionId, {
      estado: "ERROR", notas: err.message || String(err),
      incrementoCostoLlm: costoLlmAcumulado, incrementoCostoCompute: costoComputeAcumulado,
      finished_at: new Date().toISOString(),
    });
    return { ok: false, sessionId, error: err.message || String(err), etapas };
  }
}
