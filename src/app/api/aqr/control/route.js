import { NextResponse } from "next/server";
import {
  getControlSettings,
  setControlSettings,
  getConsumoMes,
  contarSesionesPorEstado,
  listComputeJobs,
  reabrirHipotesisParaReintento,
  obtenerFuentePorId,
  obtenerHipotesisPorId,
  obtenerExperimentoConUltimoResultado,
  crearSesion,
  actualizarSesion,
  contarHipotesisPorEstado,
  registrarAprendizaje,
  listExperimentsConResultados,
  listEvaluacionesPolicy,
  crearHipotesis,
  crearExperimento,
  listObservaciones,
  anularObservacion,
  obtenerExperimentoCompletoPorId,
  listConfirmacionesOos,
  obtenerPaperDeploymentPorId,
  listPaperDeployments,
  actualizarEstadoPaperDeployment,
  listSnapshotsPesos,
  listPaperPositions,
  obtenerPosicionPorId,
  resolverPosicion,
  registrarResultado,
  cerrarJobComputo,
  actualizarEstadoExperimento,
  actualizarEstadoHipotesis,
  registrarIntentoFallidoDevelop,
  actualizarCodigoSenal,
  listLearningRecords,
  listFilasMemoria,
  listValidadasConResultado,
  obtenerUltimaSesion,
  registrarEvaluacionPolicy,
} from "@/lib/aqr/db";
import { planReevaluacion } from "@/lib/aqr/engine/reevaluarValidadas";
import { reconciliarJobsHuerfanos } from "@/lib/aqr/engine/ciclo";
import { resumenDeCiclo } from "@/lib/aqr/engine/resumenCiclo";
import { construirMemoria } from "@/lib/aqr/engine/memoria";
import { anotarFinDeIntento } from "@/lib/aqr/engine/intentos";
import { listarProveedores, getComputeProvider } from "@/lib/aqr/compute";
import { listarProveedoresLlm } from "@/lib/aqr/llm";
import { consultarSaldoDeepSeek } from "@/lib/llm/deepseek";
import { formularHipotesis } from "@/lib/aqr/engine/hypothesize";
import { disenarExperimento } from "@/lib/aqr/engine/design";
import { confirmarOutOfSample } from "@/lib/aqr/engine/confirmarOos";
import { reevaluarConPolicy, validarResultado } from "@/lib/aqr/engine/validate";
import { PERFILES } from "@/lib/aqr/engine/policyEngine";
import { activarPaperTrading, calcularPesosActuales, generarPropuestas, evaluarSalvaguardas } from "@/lib/aqr/engine/paperTrading";
import { solicitarEntrenamiento } from "@/lib/aqr/engine/learning";
import { evaluarPublicacion } from "@/lib/aqr/engine/buzon";
import { listHipotesisSinPublicar, obtenerHipotesisParaPublicar, marcarHipotesisPublicada, listFuentesRechazadasSinPublicar, obtenerFuenteParaPublicar, marcarFuentePublicada } from "@/lib/aqr/db";
import { generarContenidoIngles, generarMarkdownHipotesis, generarContenidoInglesFuente, generarMarkdownFuenteRechazada } from "@/lib/aqr/engine/publicarAbierto";

/* Control Center de AQR — /pulso-mercado/aqr/control. Mismo patrón que
   /api/admin/llm y /api/trading: una clave simple en AQR_CONTROL_SECRET,
   no un sistema de usuarios. Separada de ADMIN_MODERATION_SECRET y de
   TRADING_DASHBOARD_SECRET a propósito (ver blueprint FASE 1 §8: "sin
   escritura irrestricta", cada subsistema con su propio secreto). */

function autorizado(request) {
  const secret = request.headers.get("x-admin-secret");
  const expected = process.env.AQR_CONTROL_SECRET;
  return Boolean(expected) && secret === expected;
}

export const maxDuration = 120;

export async function GET(request) {
  if (!autorizado(request)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  // Diagnóstico de solo lectura -- universo y último resultado real de
  // cada experimento, para revisar retroactivamente si alguno quedó
  // ambiguo (MIXED/INCONCLUSIVE) por poco poder estadístico (universo
  // demasiado angosto), igual que se encontró en AQR-006.
  if (new URL(request.url).searchParams.get("resumenExperimentos")) {
    const experimentos = await listExperimentsConResultados(50);
    const resumen = experimentos.map((e) => {
      const ultimo = (e.resultados || [])[0] || null;
      return {
        experimentoId: e.id,
        hipotesisId: e.hypothesis_id,
        codigo: e.hipotesis_codigo,
        nombre: e.hipotesis_nombre,
        universo: e.config?.universo,
        nUniverso: Array.isArray(e.config?.universo) ? e.config.universo.length : null,
        seriesMacro: e.config?.series_macro,
        clasificacion: ultimo?.clasificacion ?? null,
        clasificacionRazon: ultimo?.clasificacion_razon ?? null,
        metricas: ultimo?.metricas ?? null,
        creadoEl: e.created_at,
      };
    });
    return NextResponse.json({ resumen });
  }

  // Paso en el que va el último ciclo, para el seguimiento en pantalla.
  if (new URL(request.url).searchParams.get("ultimaSesion")) {
    const sesion = await obtenerUltimaSesion();
    const terminada = sesion && sesion.estado !== "EN_CURSO";
    // El saldo se consulta en vivo al terminar: es lo que queda después de ese ciclo.
    // Un backtest lento termina después del ciclo: se recoge aquí, sin esperar al siguiente.
    if (terminada) {
      await reconciliarJobsHuerfanos({ sessionId: sesion.id }).catch((err) => console.error("AQR: no se pudo recoger el backtest", sesion.id, err.message || err));
    }
    const [resumen, saldo] = terminada ? await Promise.all([resumenDeCiclo(sesion.id), consultarSaldoDeepSeek()]) : [null, null];
    return NextResponse.json({ sesion, resumen, saldoRestanteUsd: saldo?.saldoUsd ?? null });
  }

  // Memoria estadística (una fila por hipótesis, tasas por familia,
  // fallas por tipo). Solo lectura.
  if (new URL(request.url).searchParams.get("memoriaEstadistica")) {
    return NextResponse.json(construirMemoria(await listFilasMemoria()));
  }

  // Diagnóstico de solo lectura -- sondea directo a Modal el estado de
  // un job por su jobId del proveedor (no el id interno de
  // aqr.compute_jobs). Necesario porque ese jobId nunca se persiste: si
  // un ciclo deja de sondear a los 90s con el job todavía CORRIENDO, el
  // jobId solo existe en la respuesta de esa llamada -- sin esto, un job
  // así de largo queda sin forma de consultar su resultado final.
  if (new URL(request.url).searchParams.get("observaciones")) {
    return NextResponse.json({ observaciones: await listObservaciones() });
  }

  const jobIdModal = new URL(request.url).searchParams.get("estadoDeJobModal");
  if (jobIdModal) {
    const estado = await getComputeProvider().getJobStatus(jobIdModal);
    return NextResponse.json({ jobId: jobIdModal, ...estado });
  }

  // Diagnóstico de solo lectura -- aprendizajes registrados por
  // registrarAprendizaje() (código rechazado al fallar EXPERIMENT, notas
  // de diseño, etc.), los mismos que alimentan la bitácora pero que
  // listBitacora() no trae (esa solo une sesiones/decisiones/jobs).
  if (new URL(request.url).searchParams.get("aprendizajes")) {
    const registros = await listLearningRecords(100);
    return NextResponse.json({ registros });
  }

  // Diagnóstico de solo lectura -- el código de señal/comparación real
  // que DEVELOP generó para un experimento, para poder auditar a mano un
  // resultado que se ve demasiado bueno (ej. error de pronóstico exacto
  // 0, profit factor extremo) antes de confiar en la clasificación.
  const experimentoIdCodigo = new URL(request.url).searchParams.get("codigoDeExperimento");
  if (experimentoIdCodigo) {
    const experimento = await obtenerExperimentoCompletoPorId(Number(experimentoIdCodigo));
    if (!experimento) {
      return NextResponse.json({ error: `No existe el experimento ${experimentoIdCodigo}.` }, { status: 404 });
    }
    return NextResponse.json({
      experimentoId: experimento.id,
      hypothesisId: experimento.hypothesis_id,
      config: experimento.config,
      codigoSenal: experimento.codigo_senal,
      codigoComparacion: experimento.codigo_comparacion,
    });
  }

  // Diagnóstico de solo lectura -- todas las evaluaciones de Policy
  // Engine (DISCOVERY/VALIDATION) de un backtest_result dado, más
  // recientes primero. Nunca se borra ni se reemplaza una evaluación
  // vieja al pedir una nueva contra otro perfil (ver reevaluarConPolicy).
  const backtestResultId = new URL(request.url).searchParams.get("evaluacionesPolicyDe");
  if (backtestResultId) {
    const evaluaciones = await listEvaluacionesPolicy(Number(backtestResultId));
    return NextResponse.json({ backtestResultId: Number(backtestResultId), evaluaciones });
  }

  // Diagnóstico de solo lectura -- confirmaciones out-of-sample (Fase 2)
  // de un experimento, más recientes primero.
  const experimentIdOos = new URL(request.url).searchParams.get("confirmacionesOosDe");
  if (experimentIdOos) {
    const confirmaciones = await listConfirmacionesOos(Number(experimentIdOos));
    return NextResponse.json({ experimentId: Number(experimentIdOos), confirmaciones });
  }

  // Diagnóstico de solo lectura -- Fase 4 (paper trading, cuenta DEMO).
  if (new URL(request.url).searchParams.get("paperDeployments")) {
    const deployments = await listPaperDeployments();
    return NextResponse.json({ deployments });
  }
  const deploymentIdDetalle = new URL(request.url).searchParams.get("paperDeploymentDetalle");
  if (deploymentIdDetalle) {
    const [snapshots, posiciones] = await Promise.all([
      listSnapshotsPesos(Number(deploymentIdDetalle)),
      listPaperPositions(Number(deploymentIdDetalle)),
    ]);
    return NextResponse.json({ deploymentId: Number(deploymentIdDetalle), snapshots, posiciones });
  }

  const [config, consumoMes, sesionesPorEstado, jobsRecientes, saldoRealDeepSeek] = await Promise.all([
    getControlSettings(),
    getConsumoMes(),
    contarSesionesPorEstado(),
    listComputeJobs(20),
    consultarSaldoDeepSeek(),
  ]);
  return NextResponse.json({
    config, consumoMes, sesionesPorEstado, jobsRecientes, saldoRealDeepSeek,
    proveedoresComputo: listarProveedores(),
    proveedoresLlm: listarProveedoresLlm(),
    proveedorLlmActivo: process.env.AQR_LLM_PROVIDER || "anthropic",
  });
}

// presupuesto_mensual_usd ya no se usa como límite (quitado 2026-12-28 --
// el límite real ahora es el saldo de verdad de DeepSeek/Anthropic, ver
// ciclo.js) -- se saca de las claves editables para no sugerir que sigue
// haciendo algo; la columna en control_settings queda como está, sin migrar.
const CLAVES_PERMITIDAS = new Set([
  "pausado",
  "limite_experimentos_mes",
  "limite_ciclo_minutos",
]);

export async function POST(request) {
  if (!autorizado(request)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Cuerpo inválido." }, { status: 400 });
  }

  // Acción administrativa puntual: reabrir una hipótesis mal clasificada
  // por un fallo técnico (p.ej. de antes de que el ciclo distinguiera
  // fallo técnico de resultado real) -- la devuelve a DESIGNED para que
  // el backlog la retome, nunca borra ni "mejora" nada más.
  if (body.reabrirHipotesisId) {
    await reabrirHipotesisParaReintento(Number(body.reabrirHipotesisId), {
      regenerarCodigo: Boolean(body.regenerarCodigo),
    });
    return NextResponse.json({ ok: true, reabierta: Number(body.reabrirHipotesisId), regenerarCodigo: Boolean(body.regenerarCodigo) });
  }

  // Acción administrativa puntual: abandonar una hipótesis que sigue en
  // DESIGNED/EXPERIMENTAL tras agotar reintentos técnicos razonables, sin
  // llegar NUNCA a un resultado real (ej. AQR-027, 4 fallos técnicos
  // distintos en su regresión ADF/Hurst manual -- 2026-12-29). Distinto de
  // REJECTED (exige haber corrido y medido algo real) -- se reusa
  // INCONCLUSIVE del esquema existente (sin migrar el CHECK constraint)
  // porque ambos comparten el significado real: "no se pudo determinar si
  // la hipótesis es válida", solo que aquí la razón es nunca haber
  // conseguido código funcional, no falta de poder estadístico. Lo
  // importante es sacarla del backlog automático (obtenerHipotesisDesigned
  // Pendiente solo mira estado='DESIGNED'), para que la próxima corrida
  // programada no la vuelva a intentar sola.
  if (body.abandonarHipotesisId) {
    const hipotesis = await obtenerHipotesisPorId(Number(body.abandonarHipotesisId));
    if (!hipotesis) {
      return NextResponse.json({ error: `No existe la hipótesis ${body.abandonarHipotesisId}.` }, { status: 404 });
    }
    if (hipotesis.estado !== "DESIGNED" && hipotesis.estado !== "EXPERIMENTAL") {
      return NextResponse.json({ error: `${hipotesis.codigo} está en estado ${hipotesis.estado}, no DESIGNED/EXPERIMENTAL -- no tiene sentido abandonarla (ya tiene un resultado real, o ya está fuera del backlog).` }, { status: 400 });
    }
    await actualizarEstadoHipotesis(hipotesis.id, "INCONCLUSIVE");
    await registrarAprendizaje({
      sessionId: null, hypothesisId: hipotesis.id, tipo: "nota",
      contenido: `${hipotesis.codigo}: abandonada a petición del usuario -- ${body.razon || "agotó reintentos técnicos razonables sin llegar nunca a un resultado real"}. Clasificada INCONCLUSIVE (no REJECTED: nunca corrió con métricas reales) -- sale del backlog automático.`,
    });
    return NextResponse.json({ ok: true, abandonada: { id: hipotesis.id, codigo: hipotesis.codigo, estadoAnterior: hipotesis.estado } });
  }

  // Acción administrativa puntual: re-correr HYPOTHESIZE sobre una fuente
  // ya descubierta que antes se descartó por "no viable" -- útil cuando
  // la razón del rechazo (ej. le faltaba un tipo de dato) ya no aplica.
  // No reabre nada (no había hipótesis que reabrir: HYPOTHESIZE nunca creó
  // una fila si dijo no-viable), simplemente le da a esa fuente una
  // segunda oportunidad real, con el prompt actual, no uno retocado ad hoc.
  if (body.reformularFuenteId) {
    const fuente = await obtenerFuentePorId(Number(body.reformularFuenteId));
    if (!fuente) {
      return NextResponse.json({ error: `No existe la fuente ${body.reformularFuenteId}.` }, { status: 404 });
    }
    const sessionId = await crearSesion("manual");
    const conteoHipotesis = await contarHipotesisPorEstado();
    const totalHipotesis = Object.values(conteoHipotesis).reduce((a, b) => a + b, 0);
    const resultado = await formularHipotesis({ sessionId, fuente, siguienteNumero: totalHipotesis + 1 });
    await actualizarSesion(sessionId, {
      estado: "COMPLETADO",
      etapa_actual: "HYPOTHESIZE",
      incrementoCostoLlm: resultado.costoUsd || 0,
      notas: resultado.ok
        ? (resultado.viable ? `Reformulada desde fuente #${fuente.id}: viable, se creó ${resultado.hipotesis?.codigo}.` : `Reformulada desde fuente #${fuente.id}: sigue no viable -- ${resultado.razon}`)
        : `Reformulada desde fuente #${fuente.id}: error -- ${resultado.error}`,
      finished_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: resultado.ok, sessionId, fuente: { id: fuente.id, titulo: fuente.titulo }, resultado });
  }

  // Acción administrativa puntual: re-correr DESIGN sobre una hipótesis
  // ya MIXED/REJECTED/INCONCLUSIVE, con el universo explícitamente
  // ampliado -- NUNCA para "intentar hasta que pase" (eso es p-hacking,
  // justo lo que el pre-registro existe para evitar), sino como una
  // decisión de diseño genuina tomada ANTES de ver el nuevo resultado:
  // más poder estadístico (una canasta en vez de un solo ticker), no
  // un ajuste posterior al resultado ya visto. Crea un experimento
  // NUEVO -- nunca borra ni sobreescribe el anterior, que queda en la
  // bitácora para comparar.
  if (body.ampliarDisenoHipotesisId) {
    const hipotesis = await obtenerHipotesisPorId(Number(body.ampliarDisenoHipotesisId));
    if (!hipotesis) {
      return NextResponse.json({ error: `No existe la hipótesis ${body.ampliarDisenoHipotesisId}.` }, { status: 404 });
    }
    const hipotesisAmpliada = {
      ...hipotesis,
      universo: `${hipotesis.universo || ""} -- AMPLIAR el universo esta vez a una canasta de al menos 60-100 acciones u ETFs líquidos de EE.UU. (nunca un solo ticker) si la hipótesis es de selección cross-sectional, para más poder estadístico; es una decisión de diseño tomada antes de ver el resultado, no un ajuste posterior.`,
    };
    const design = await disenarExperimento({ hipotesis: hipotesisAmpliada });
    if (!design.ok) {
      return NextResponse.json({ ok: false, error: design.error, costoUsd: design.costoUsd || 0 });
    }
    await registrarAprendizaje({
      sessionId: null, hypothesisId: hipotesis.id, tipo: "nota",
      contenido: `${hipotesis.codigo}: diseño ampliado (nuevo experimento #${design.experimento.id}) tras resultado ${hipotesis.estado} -- universo extendido a una canasta en vez de un solo ticker, decisión tomada antes de ver el nuevo resultado.`,
    });
    return NextResponse.json({ ok: true, hipotesis: { id: hipotesis.id, codigo: hipotesis.codigo }, experimento: design.experimento, costoUsd: design.costoUsd || 0 });
  }

  // Re-diseñar una hipótesis YA clasificada desde cero, con el diseño
  // actual de DESIGN (sin ningún hint extra, a diferencia de
  // ampliarDisenoHipotesisId) -- uso típico: DESIGN ganó una capacidad
  // nueva (ej. config.comparacion/Diebold-Mariano, Policy Engine Fase 1)
  // después de que esta hipótesis ya corrió, y vale la pena ver si el
  // nuevo diseño la cubre. Crea un experimento NUEVO, nunca toca el
  // anterior, y dentro de disenarExperimento ya pone la hipótesis de
  // vuelta en 'DESIGNED' -- el próximo /api/aqr/ciclo la retoma del
  // backlog como cualquier otra.
  if (body.redisenarHipotesisId) {
    const hipotesis = await obtenerHipotesisPorId(Number(body.redisenarHipotesisId));
    if (!hipotesis) {
      return NextResponse.json({ error: `No existe la hipótesis ${body.redisenarHipotesisId}.` }, { status: 404 });
    }
    // notaDiseno (opcional): misma mecánica que ampliarDisenoHipotesisId
    // (se adjunta a hipotesis.universo antes de llamar a DESIGN), pero con
    // texto libre en vez de un hint fijo -- para decisiones de diseño
    // genuinas tomadas ANTES de ver el nuevo resultado (ej. reducir
    // universo/periodo por costo computacional), nunca para ajustar
    // después de ver un veredicto.
    const hipotesisParaDiseno = body.notaDiseno
      ? { ...hipotesis, universo: `${hipotesis.universo || ""} -- ${String(body.notaDiseno)}` }
      : hipotesis;
    const design = await disenarExperimento({ hipotesis: hipotesisParaDiseno });
    if (!design.ok) {
      return NextResponse.json({ ok: false, error: design.error, costoUsd: design.costoUsd || 0 });
    }
    await registrarAprendizaje({
      sessionId: null, hypothesisId: hipotesis.id, tipo: "nota",
      contenido: `${hipotesis.codigo}: re-diseñada desde cero (nuevo experimento #${design.experimento.id}) tras resultado ${hipotesis.estado} -- comparacion.requerida=${design.experimento.config?.comparacion?.requerida ?? "?"}${body.notaDiseno ? ` -- notaDiseno: ${body.notaDiseno}` : ""}.`,
    });
    return NextResponse.json({ ok: true, hipotesis: { id: hipotesis.id, codigo: hipotesis.codigo }, experimento: design.experimento, costoUsd: design.costoUsd || 0 });
  }

  // Uso administrativo puntual: DISCOVER+HYPOTHESIZE solo intentan la
  // primera fuente nueva que encuentran cada ciclo, y esa fuente debe ser
  // un paper RECIENTE (últimos 2-3 meses) -- por diseño, casi nunca un
  // paper nuevo replica un factor ya clásico (ej. momentum cross-sectional
  // 12-1), así que encadenar varios dominios forzados puede fallar varias
  // veces seguidas sin producir nada testeable con los datos de AQR
  // (confirmado el 2026-12-27: 5 intentos distintos de dominio, todos
  // no viables). Esta acción permite registrar directamente una hipótesis
  // sin pasar por DISCOVER/HYPOTHESIZE, siempre que esté fundamentada en
  // evidencia académica real y ya asentada (no inventada) -- queda en
  // PROPOSED igual que cualquier otra, así que el próximo /api/aqr/ciclo
  // la retoma del backlog y corre DESIGN con el mismo rigor de siempre.
  if (body.buzon) {
    return NextResponse.json(await evaluarPublicacion(body.buzon));
  }

  // Corrige un error en el código de señal de un experimento sin regenerarlo
  // (mismas reglas, solo el arreglo) y devuelve la hipótesis al backlog. Los
  // resultados anteriores se conservan; el ciclo agrega uno nuevo.
  // Estrategia con reglas ya fijas (p.ej. una del usuario): se registra con su
  // diseño y su código, sin que DESIGN ni DEVELOP la reinterpreten. El ciclo la
  // toma como cualquier hipótesis DESIGNED, y DECIDE puede continuar su línea.
  if (body.registrarEstrategiaFija) {
    const { hipotesis: h, config, codigo, invalida } = body.registrarEstrategiaFija;
    if (!h?.nombre || !h.descripcion || !h.fundamento || !h.universo || !h.horizonte || !h.metricaExito
      || !Array.isArray(config?.universo) || !config.periodo_inicio || !config.periodo_fin || !codigo) {
      return NextResponse.json({ error: "Faltan campos de la hipótesis, del diseño o el código." }, { status: 400 });
    }
    const total = Object.values(await contarHipotesisPorEstado()).reduce((a, b) => a + b, 0);
    const hipotesis = await crearHipotesis({
      sessionId: null, sourceId: null, codigo: `AQR-${String(total + 1).padStart(3, "0")}`,
      nombre: h.nombre, descripcion: h.descripcion, fundamento: h.fundamento,
      universo: h.universo, horizonte: h.horizonte, metricaExito: h.metricaExito, riesgos: h.riesgos || null,
    });
    const experimento = await crearExperimento({ hypothesisId: hipotesis.id, config, datasetHash: null });
    await actualizarCodigoSenal(experimento.id, { codigoSenal: codigo, codigoComparacion: null, desarrolloOk: true });
    await actualizarEstadoHipotesis(hipotesis.id, "DESIGNED");
    await registrarAprendizaje({
      sessionId: null, hypothesisId: hipotesis.id, tipo: "nota",
      contenido: `${hipotesis.codigo}: registrada con reglas y código fijos (sin DESIGN ni DEVELOP).`,
    });
    // Deja anotado, en la hipótesis anterior, por qué su veredicto ya no cuenta.
    if (invalida?.hypothesisId && invalida.motivo) {
      await registrarAprendizaje({
        sessionId: null, hypothesisId: invalida.hypothesisId, tipo: "nota",
        contenido: `El veredicto anterior no es válido: ${invalida.motivo} Reemplazada por ${hipotesis.codigo}.`,
      });
    }
    return NextResponse.json({ ok: true, hipotesis: hipotesis.codigo, experimentoId: experimento.id });
  }

  if (body.anularObservacion) {
    const { id, motivo } = body.anularObservacion;
    const anulada = motivo ? await anularObservacion(Number(id)) : null;
    if (!anulada) return NextResponse.json({ error: "Falta el motivo, o no hay una observación activa con ese id." }, { status: 400 });
    await registrarAprendizaje({ sessionId: null, hypothesisId: anulada.hypothesis_id, tipo: "nota", contenido: `Observación anulada: ${motivo}` });
    return NextResponse.json({ ok: true });
  }

  if (body.corregirCodigo) {
    const { experimentoId, codigo, motivo } = body.corregirCodigo;
    const experimento = await obtenerExperimentoCompletoPorId(Number(experimentoId));
    if (!experimento || !codigo || !motivo) {
      return NextResponse.json({ error: "Faltan experimentoId válido, codigo o motivo." }, { status: 400 });
    }
    const hipotesis = await obtenerHipotesisPorId(experimento.hypothesis_id);
    await actualizarCodigoSenal(experimento.id, { codigoSenal: codigo, codigoComparacion: experimento.codigo_comparacion, desarrolloOk: true });
    await reabrirHipotesisParaReintento(hipotesis.id);
    await registrarAprendizaje({
      sessionId: null, hypothesisId: hipotesis.id, tipo: "nota",
      contenido: `${hipotesis.codigo}: código de señal corregido a mano (experimento #${experimento.id}) y reabierta. Motivo: ${motivo}. El veredicto anterior no es válido.`,
    });
    return NextResponse.json({ ok: true, hipotesis: hipotesis.codigo });
  }

  if (body.proponerHipotesisManual) {
    const h = body.proponerHipotesisManual;
    if (!h.nombre || !h.descripcion || !h.fundamento || !h.universo || !h.horizonte || !h.metricaExito) {
      return NextResponse.json({ error: "Faltan campos obligatorios (nombre, descripcion, fundamento, universo, horizonte, metricaExito)." }, { status: 400 });
    }
    const conteoHipotesis = await contarHipotesisPorEstado();
    const totalHipotesis = Object.values(conteoHipotesis).reduce((a, b) => a + b, 0);
    const codigo = `AQR-${String(totalHipotesis + 1).padStart(3, "0")}`;
    const hipotesis = await crearHipotesis({
      sessionId: null, sourceId: null, codigo,
      nombre: h.nombre, descripcion: h.descripcion, fundamento: h.fundamento,
      universo: h.universo, horizonte: h.horizonte, metricaExito: h.metricaExito, riesgos: h.riesgos || null,
    });
    await registrarAprendizaje({
      sessionId: null, hypothesisId: hipotesis.id, tipo: "nota",
      contenido: `${codigo}: propuesta manualmente (sin pasar por DISCOVER/HYPOTHESIZE) tras varios intentos de dominio sin fuente viable -- fundamentada en literatura académica ya asentada, no en un paper nuevo descubierto. Queda en PROPOSED para que DESIGN la tome del backlog normal.`,
    });
    return NextResponse.json({ ok: true, hipotesis });
  }

  // Cierra formalmente un job de Modal que el ciclo dejó "pendiente"
  // (seguía CORRIENDO tras los 90s que correrCiclo() sondea antes de
  // seguir) -- el jobId del proveedor nunca se persiste, así que hay que
  // pasarlo a mano (se guarda en la nota de la etapa EXPERIMENT de esa
  // sesión). Repite exactamente la misma secuencia que ciclo.js corre
  // para un job que sí terminó dentro de la ventana de sondeo:
  // registrarResultado -> actualizarEstadoExperimento -> validarResultado
  // (o, si falló/sin métricas, revertir a DESIGNED + registrar el
  // intento fallido), para que este experimento termine exactamente en
  // el mismo estado que si el job hubiera sido un poco más rápido.
  if (body.cerrarJobPendienteId) {
    const experimento = await obtenerExperimentoCompletoPorId(Number(body.cerrarJobPendienteId));
    if (!experimento) {
      return NextResponse.json({ error: `No existe el experimento ${body.cerrarJobPendienteId}.` }, { status: 404 });
    }
    if (!body.jobIdModal) {
      return NextResponse.json({ error: "Falta jobIdModal (el jobId que Modal devolvió al enviar este backtest)." }, { status: 400 });
    }
    const hipotesis = await obtenerHipotesisPorId(experimento.hypothesis_id);
    const provider = getComputeProvider();
    const estado = await provider.getJobStatus(body.jobIdModal);
    if (estado.estado === "CORRIENDO") {
      return NextResponse.json({ ok: false, pendiente: true, nota: "El job sigue corriendo en Modal -- todavía no hay nada que cerrar." });
    }
    if (body.jobInternoId) {
      await cerrarJobComputo(Number(body.jobInternoId), { estado: estado.estado, costoUsd: estado.costoUsd || 0, error: estado.error });
    }
    if (estado.estado !== "COMPLETADO") {
      await anotarFinDeIntento({ experimentId: experimento.id, error: estado.error || "El job de cómputo terminó en ERROR." });
      await actualizarEstadoExperimento(experimento.id, "PENDIENTE");
      await actualizarEstadoHipotesis(hipotesis.id, "DESIGNED");
      await registrarIntentoFallidoDevelop(experimento.id);
      await actualizarCodigoSenal(experimento.id, { codigoSenal: null, desarrolloOk: false });
      return NextResponse.json({ ok: true, clasificacion: null, razon: `El job de cómputo terminó en ERROR: ${estado.error || "sin detalle"} -- se reintentará con código regenerado.` });
    }
    const resultado = await registrarResultado({
      experimentId: experimento.id,
      metricas: estado.resultado?.metricas ?? null,
      series: estado.resultado?.series,
      veredicto: estado.resultado?.nota || null,
      proveedor: provider.nombre,
    });
    await anotarFinDeIntento({ experimentId: experimento.id, resultado });
    if (!resultado.metricas) {
      await actualizarEstadoExperimento(experimento.id, "PENDIENTE");
      await actualizarEstadoHipotesis(hipotesis.id, "DESIGNED");
      await registrarIntentoFallidoDevelop(experimento.id);
      await actualizarCodigoSenal(experimento.id, { codigoSenal: null, desarrolloOk: false });
      return NextResponse.json({ ok: true, clasificacion: null, razon: `El backtest terminó sin métricas: ${resultado.veredicto || "sin detalle"} -- se reintentará con código regenerado.` });
    }
    await actualizarEstadoExperimento(experimento.id, "COMPLETADO");
    const validacion = await validarResultado({ hipotesis, experimento, resultado });
    return NextResponse.json({ ok: true, experimentoId: experimento.id, resultado, validacion });
  }

  // Fase 2 del roadmap de aplicación real: corre la confirmación
  // out-of-sample sobre la ventana reservada de un experimento ya
  // existente (mismo código de señal/comparación, sin tocar nada) --
  // ver lib/aqr/engine/confirmarOos.js. Guarda una fila nueva en
  // aqr.oos_confirmations sin tocar la clasificación original.
  if (body.confirmarOosExperimentoId) {
    const experimento = await obtenerExperimentoCompletoPorId(Number(body.confirmarOosExperimentoId));
    if (!experimento) {
      return NextResponse.json({ error: `No existe el experimento ${body.confirmarOosExperimentoId}.` }, { status: 404 });
    }
    const resultado = await confirmarOutOfSample({ experimento });
    if (!resultado.ok) {
      return NextResponse.json({ ok: false, error: resultado.error, costoUsd: resultado.costoUsd || 0 });
    }
    return NextResponse.json({ ok: true, confirmacion: resultado.confirmacion, costoUsd: resultado.costoUsd || 0 });
  }

  // Re-evaluar todas las VALIDATED con la regla vigente (ver
  // engine/reevaluarValidadas.js). Sin `aplicar` solo devuelve el plan y no
  // escribe nada. body: { reevaluarValidadas: true, aplicar?: ["AQR-001"] }
  // -- solo se cambian los códigos pedidos que sigan requiriendo el cambio.
  if (body.reevaluarValidadas) {
    const plan = planReevaluacion(await listValidadasConResultado());
    const aplicar = Array.isArray(body.aplicar) ? new Set(body.aplicar) : null;
    const aplicados = [];
    for (const p of aplicar ? plan.filter((x) => x.cambia && aplicar.has(x.codigo)) : []) {
      await registrarEvaluacionPolicy({
        backtestResultId: p.resultadoId,
        hypothesisId: p.hipotesisId,
        perfil: p.evaluacion.perfil,
        policyVersion: p.evaluacion.policyVersion,
        estado: p.evaluacion.estado,
        parametros: p.evaluacion.parametros,
        criteriosCumplidos: p.evaluacion.criteriosCumplidos,
        criteriosIncumplidos: p.evaluacion.criteriosIncumplidos,
        explicacion: p.evaluacion.explicacion,
        recomendacion: p.evaluacion.recomendacion,
      });
      await actualizarEstadoHipotesis(p.hipotesisId, p.nuevo);
      aplicados.push(p.codigo);
    }
    return NextResponse.json({
      ok: true,
      aplicados,
      plan: plan.map(({ codigo, nombre, cambia, nuevo, dsr, aproximado, placebo, motivo }) => ({ codigo, nombre, cambia, nuevo, dsr, aproximado, placebo, motivo })),
    });
  }

  // POLICY ENGINE: re-evaluar el backtest_result más reciente de un
  // experimento contra un perfil distinto (ej. VALIDATION, una vez que ya
  // pasó DISCOVERY) -- NUNCA sobreescribe la clasificación original de
  // VALIDATE ni hypotheses.estado; solo agrega una fila versionada nueva
  // en aqr.policy_evaluations (ver lib/aqr/engine/validate.js,
  // reevaluarConPolicy).
  if (body.reevaluarPolicyExperimentoId) {
    const perfil = Object.keys(PERFILES).includes(body.perfil) ? body.perfil : null;
    if (!perfil) {
      return NextResponse.json({ error: `perfil debe ser uno de: ${Object.keys(PERFILES).join(", ")}.` }, { status: 400 });
    }
    const exp = await obtenerExperimentoConUltimoResultado(Number(body.reevaluarPolicyExperimentoId));
    if (!exp || !exp.resultado) {
      return NextResponse.json({ error: `No existe el experimento ${body.reevaluarPolicyExperimentoId}, o no tiene ningún backtest_result todavía.` }, { status: 404 });
    }
    const hipotesis = await obtenerHipotesisPorId(exp.hypothesis_id);
    // DEPLOYMENT (Fase 3) es el único perfil que de verdad usa esto --
    // sin confirmaciones registradas, su criterio simplemente no se
    // cumple (ver evaluarReproduccionesOos), nunca un PASS por defecto.
    const confirmacionesOos = perfil === "DEPLOYMENT" ? await listConfirmacionesOos(exp.id) : undefined;
    try {
      const evaluacion = await reevaluarConPolicy({ hipotesis, resultado: exp.resultado, config: exp.config, perfil, confirmacionesOos });
      return NextResponse.json({ ok: true, experimentoId: exp.id, hipotesisId: exp.hypothesis_id, evaluacion });
    } catch (err) {
      return NextResponse.json({ ok: false, error: err.message || String(err) }, { status: 400 });
    }
  }

  // ========== Fase 4: Learning Engine (ver lib/aqr/engine/learning.js)
  // -- entrena SOLO si hay evidencia real, informativa y balanceada
  // suficiente; nunca promueve nada a ACTIVO sin aprobación humana
  // aparte. body: { entrenarModelo: true } ==========
  if (body.entrenarModelo) {
    try {
      const resultado = await solicitarEntrenamiento();
      return NextResponse.json(resultado);
    } catch (err) {
      return NextResponse.json({ ok: false, error: err.message || String(err) }, { status: 500 });
    }
  }

  // ========== Fase 5: Repositorio abierto (ver
  // lib/aqr/engine/publicarAbierto.js) -- genera el contenido en
  // inglés (markdown + traducción) de cada hipótesis con veredicto
  // real todavía no publicada, SIN tocar la DB; quien llama decide
  // si de verdad lo publica y recién entonces confirma con
  // marcarPublicadasRepoAbierto. body: { generarContenidoRepoAbierto: true, limite? }
  // body: { generarContenidoRepoAbierto: true, ids: [1,2,3] } -- regenera esos
  // IDs puntuales sin importar si ya se publicaron antes (backfill, ej. agregar
  // la sección "Source paper" a hipótesis publicadas antes de que existiera) ==========
  if (body.generarContenidoRepoAbierto) {
    try {
      const pendientes = Array.isArray(body.ids)
        ? body.ids.map((id) => ({ id }))
        : await listHipotesisSinPublicar(body.limite || 10);
      const archivos = [];
      let costoLlmAcumulado = 0;
      for (const p of pendientes) {
        const datos = await obtenerHipotesisParaPublicar(p.id);
        if (!datos) continue;
        const codigo = p.codigo || datos.hipotesis.codigo;
        const contenido = await generarContenidoIngles(datos);
        if (!contenido.ok) {
          archivos.push({ hipotesisId: p.id, codigo, error: contenido.error });
          continue;
        }
        costoLlmAcumulado += contenido.costoUsd || 0;
        const markdown = generarMarkdownHipotesis({ ...datos, finding: contenido.finding, traducciones: contenido.traducciones });
        archivos.push({ hipotesisId: p.id, codigo, filename: `strategies/${codigo}.md`, markdown });
      }
      return NextResponse.json({ ok: true, total: pendientes.length, archivos, costoLlmAcumulado });
    } catch (err) {
      return NextResponse.json({ ok: false, error: err.message || String(err) }, { status: 500 });
    }
  }

  // Confirma que una tanda de hipótesis ya se publicó de verdad en el
  // repo (commit+push hechos fuera de esta API) -- recién entonces se
  // marcan para no volver a publicarlas. body: { marcarPublicadasRepoAbierto: [1,2,3] } ==========
  if (Array.isArray(body.marcarPublicadasRepoAbierto)) {
    try {
      for (const id of body.marcarPublicadasRepoAbierto) await marcarHipotesisPublicada(id);
      return NextResponse.json({ ok: true, marcadas: body.marcarPublicadasRepoAbierto });
    } catch (err) {
      return NextResponse.json({ ok: false, error: err.message || String(err) }, { status: 500 });
    }
  }

  // ========== Fase 5b (2026-12-29, a pedido del usuario): papers que
  // DISCOVER encontró y HYPOTHESIZE rechazó (nunca llegaron a ser una
  // hipótesis, nunca corrió un backtest) -- se publican igual, con la
  // razón del rechazo, porque un dato que a AQR le falta puede estar
  // disponible para otro proyecto. Mismo patrón que generarContenidoRepoAbierto:
  // no toca la DB, quien llama decide si de verdad lo publica.
  // body: { generarContenidoFuentesRechazadas: true, limite? } ==========
  if (body.generarContenidoFuentesRechazadas) {
    try {
      const pendientes = await listFuentesRechazadasSinPublicar(body.limite || 10);
      const archivos = [];
      let costoLlmAcumulado = 0;
      for (const p of pendientes) {
        const fuente = await obtenerFuenteParaPublicar(p.id);
        if (!fuente) continue;
        const contenido = await generarContenidoInglesFuente({ fuente });
        if (!contenido.ok) {
          archivos.push({ fuenteId: p.id, titulo: p.titulo, error: contenido.error });
          continue;
        }
        costoLlmAcumulado += contenido.costoUsd || 0;
        const markdown = generarMarkdownFuenteRechazada({ fuente, razonEn: contenido.razonEn, resumenEn: contenido.resumenEn });
        archivos.push({ fuenteId: p.id, titulo: p.titulo, filename: `papers-reviewed/PAPER-${p.id}.md`, markdown });
      }
      return NextResponse.json({ ok: true, total: pendientes.length, archivos, costoLlmAcumulado });
    } catch (err) {
      return NextResponse.json({ ok: false, error: err.message || String(err) }, { status: 500 });
    }
  }

  // Confirma que una tanda de fuentes rechazadas ya se publicó de
  // verdad (commit+push hechos fuera de esta API) -- recién entonces
  // se marcan para no volver a publicarlas.
  // body: { marcarFuentesRechazadasPublicadas: [1,2,3] } ==========
  if (Array.isArray(body.marcarFuentesRechazadasPublicadas)) {
    try {
      for (const id of body.marcarFuentesRechazadasPublicadas) await marcarFuentePublicada(id);
      return NextResponse.json({ ok: true, marcadas: body.marcarFuentesRechazadasPublicadas });
    } catch (err) {
      return NextResponse.json({ ok: false, error: err.message || String(err) }, { status: 500 });
    }
  }

  // ========== Fase 4: Paper trading (cuenta DEMO de eToro, modo
  // semi-autónomo -- ver lib/aqr/engine/paperTrading.js) ==========

  // Activa paper trading para un experimento ya PASS contra DEPLOYMENT.
  // body: { activarPaperTradingExperimentoId, capitalAsignadoUsd }
  if (body.activarPaperTradingExperimentoId) {
    const experimento = await obtenerExperimentoCompletoPorId(Number(body.activarPaperTradingExperimentoId));
    if (!experimento) {
      return NextResponse.json({ error: `No existe el experimento ${body.activarPaperTradingExperimentoId}.` }, { status: 404 });
    }
    const resultado = await activarPaperTrading({ experimento, capitalAsignadoUsd: Number(body.capitalAsignadoUsd) });
    if (!resultado.ok) return NextResponse.json(resultado, { status: 400 });
    await registrarAprendizaje({
      sessionId: null, hypothesisId: experimento.hypothesis_id, tipo: "nota",
      contenido: `Experimento #${experimento.id}: paper trading activado (deployment #${resultado.deployment.id}, capital $${body.capitalAsignadoUsd}) -- modo semi-autónomo, cuenta DEMO de eToro, cada operación requiere aprobación humana explícita.`,
    });
    return NextResponse.json({ ok: true, deployment: resultado.deployment });
  }

  // Le pide a Modal el peso objetivo de hoy (solo_pesos_actuales) y
  // guarda un snapshot nuevo. body: { calcularPesosDeploymentId }
  if (body.calcularPesosDeploymentId) {
    const deployment = await obtenerPaperDeploymentPorId(Number(body.calcularPesosDeploymentId));
    if (!deployment) {
      return NextResponse.json({ error: `No existe el deployment ${body.calcularPesosDeploymentId}.` }, { status: 404 });
    }
    const experimento = await obtenerExperimentoCompletoPorId(deployment.experiment_id);
    const resultado = await calcularPesosActuales({ deployment, experimento });
    if (!resultado.ok) return NextResponse.json(resultado, { status: 400 });
    return NextResponse.json({ ok: true, snapshot: resultado.snapshot, costoUsd: resultado.costoUsd });
  }

  // Diff puro (sin tocar ningún bróker) entre el snapshot y el libro
  // propio de AQR -- genera filas PROPUESTA en aqr.paper_positions.
  // body: { generarPropuestasDeploymentId, snapshotId }
  if (body.generarPropuestasDeploymentId) {
    const deployment = await obtenerPaperDeploymentPorId(Number(body.generarPropuestasDeploymentId));
    if (!deployment) {
      return NextResponse.json({ error: `No existe el deployment ${body.generarPropuestasDeploymentId}.` }, { status: 404 });
    }
    const snapshots = await listSnapshotsPesos(deployment.id);
    const snapshot = body.snapshotId ? snapshots.find((s) => s.id === Number(body.snapshotId)) : snapshots[0];
    if (!snapshot) {
      return NextResponse.json({ error: "No hay ningún snapshot de pesos para este deployment -- corre calcularPesosDeploymentId primero." }, { status: 400 });
    }
    const resultado = await generarPropuestas({ deployment, snapshot });
    return NextResponse.json({ ok: true, propuestas: resultado.propuestas });
  }

  // Registra lo que de verdad pasó al intentar una propuesta en eToro
  // (siempre después del hecho) -- nunca ejecuta nada por sí solo.
  // body: { resolverPosicionId, estado, etoroOrderId, etoroPositionId, nota }
  if (body.resolverPosicionId) {
    const ESTADOS_VALIDOS = new Set(["EJECUTADA", "RECHAZADA", "EXPIRADA", "CERRADA"]);
    if (!ESTADOS_VALIDOS.has(body.estado)) {
      return NextResponse.json({ error: `estado debe ser uno de: ${[...ESTADOS_VALIDOS].join(", ")}.` }, { status: 400 });
    }
    const posicion = await obtenerPosicionPorId(Number(body.resolverPosicionId));
    if (!posicion) {
      return NextResponse.json({ error: `No existe la posición ${body.resolverPosicionId}.` }, { status: 404 });
    }
    const resuelta = await resolverPosicion(posicion.id, {
      estado: body.estado, etoroOrderId: body.etoroOrderId, etoroPositionId: body.etoroPositionId, nota: body.nota,
      precioEntrada: body.precioEntrada,
    });
    return NextResponse.json({ ok: true, posicion: resuelta });
  }

  // Capa de salvaguarda (stop-loss por posición en múltiplos de ATR +
  // circuit breaker de portafolio por drawdown desde el máximo) -- ver
  // lib/aqr/engine/paperTrading.js, evaluarSalvaguardas. Puro cálculo,
  // solo crea propuestas de cierre (mismo mecanismo que
  // generarPropuestas); correr antes de pedir nuevas propuestas.
  // body: { evaluarSalvaguardasDeploymentId, stopLossAtrMultiplo?, drawdownPortafolioMaximo? }
  if (body.evaluarSalvaguardasDeploymentId) {
    const deployment = await obtenerPaperDeploymentPorId(Number(body.evaluarSalvaguardasDeploymentId));
    if (!deployment) {
      return NextResponse.json({ error: `No existe el deployment ${body.evaluarSalvaguardasDeploymentId}.` }, { status: 404 });
    }
    const resultado = await evaluarSalvaguardas({
      deployment,
      ...(body.stopLossAtrMultiplo ? { stopLossAtrMultiplo: Number(body.stopLossAtrMultiplo) } : {}),
      ...(body.drawdownPortafolioMaximo ? { drawdownPortafolioMaximo: Number(body.drawdownPortafolioMaximo) } : {}),
    });
    return NextResponse.json(resultado);
  }

  // Pausa/reanuda/detiene un deployment -- nunca borra el historial.
  // body: { cambiarEstadoPaperDeploymentId, estado: "ACTIVA"|"PAUSADA"|"DETENIDA" }
  if (body.cambiarEstadoPaperDeploymentId) {
    const ESTADOS_VALIDOS = new Set(["ACTIVA", "PAUSADA", "DETENIDA"]);
    if (!ESTADOS_VALIDOS.has(body.estado)) {
      return NextResponse.json({ error: `estado debe ser uno de: ${[...ESTADOS_VALIDOS].join(", ")}.` }, { status: 400 });
    }
    await actualizarEstadoPaperDeployment(Number(body.cambiarEstadoPaperDeploymentId), body.estado);
    return NextResponse.json({ ok: true, deploymentId: Number(body.cambiarEstadoPaperDeploymentId), estado: body.estado });
  }

  const parcial = {};
  for (const [k, v] of Object.entries(body)) {
    if (CLAVES_PERMITIDAS.has(k)) parcial[k] = v;
  }
  if (Object.keys(parcial).length === 0) {
    return NextResponse.json({ error: "Nada que actualizar." }, { status: 400 });
  }
  const config = await setControlSettings(parcial);
  return NextResponse.json({ config });
}
