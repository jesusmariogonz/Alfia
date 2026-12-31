/* ============================================================
   PAPER TRADING — Fase 4 del roadmap de aplicación real a mercados.
   ------------------------------------------------------------
   Modo semi-autónomo, por decisión explícita del usuario (2026-12-27):
   AQR calcula la posición objetivo de HOY de una hipótesis ya
   DEPLOYMENT (todo código, determinista, nunca toca ningún bróker) y
   genera propuestas de operación -- pero la ejecución real en eToro
   (prepare-trade / place-trade) la hace un humano, en el chat, con
   aprobación explícita de cada operación. Nunca la cuenta real de
   eToro, solo la demo (decisión explícita, misma fecha).

   AQR comparte la cuenta demo con otros pilotos (ej. mean-reversion
   manual) -- por eso nunca interpreta el estado completo de la cuenta
   como "suyo": `listPosicionesAbiertas` solo mira el libro propio de
   AQR (aqr.paper_positions, estado EJECUTADA), nunca el portafolio
   entero de eToro. Esto es lo único que garantiza que AQR no proponga
   cerrar o pisar una posición que pertenece a otro piloto.
   ============================================================ */

import { getComputeProvider } from "@/lib/aqr/compute";
import {
  obtenerUltimaEvaluacionPolicyDeExperimento, crearPaperDeployment, obtenerPaperDeploymentPorId,
  registrarSnapshotPesos, listPosicionesAbiertas, crearPropuestaPosicion,
  crearJobComputo, cerrarJobComputo, actualizarPicoDeployment, actualizarEstadoPaperDeployment,
  registrarAprendizaje,
} from "@/lib/aqr/db";
import { fetchDailyCandlesRange, calcularATR } from "@/lib/mercados/finnhub";

function hoyIso() {
  return new Date().toISOString().slice(0, 10);
}

/** Solo se puede activar paper trading sobre un experimento que ya
 *  pasó (PASS) el perfil DEPLOYMENT -- el más estricto del laboratorio,
 *  con reproducciones out-of-sample independientes (Fase 2 y 3). Nunca
 *  se salta este chequeo, ni siquiera desde el admin. */
export async function activarPaperTrading({ experimento, capitalAsignadoUsd }) {
  if (!experimento?.codigo_senal) {
    return { ok: false, error: "El experimento no tiene codigo_senal aceptado." };
  }
  const evaluacion = await obtenerUltimaEvaluacionPolicyDeExperimento(experimento.id, "DEPLOYMENT");
  if (!evaluacion || evaluacion.estado !== "PASS") {
    return {
      ok: false,
      error: `Este experimento no tiene una evaluación PASS contra el perfil DEPLOYMENT (estado actual: ${evaluacion?.estado ?? "ninguna evaluación DEPLOYMENT registrada"}). ` +
        "Paper trading exige el filtro más estricto del laboratorio -- ver lib/aqr/engine/policyEngine.js.",
    };
  }
  if (!capitalAsignadoUsd || capitalAsignadoUsd <= 0) {
    return { ok: false, error: "capitalAsignadoUsd debe ser un número positivo." };
  }
  const deployment = await crearPaperDeployment({
    experimentId: experimento.id, hypothesisId: experimento.hypothesis_id, capitalAsignadoUsd,
  });
  return { ok: true, deployment };
}

/** Le pide a Modal (mismo proveedor que EXPERIMENT) el peso objetivo de
 *  HOY con la señal ya congelada -- ver backtest.py, solo_pesos_actuales.
 *  No corre ningún backtest ni mide nada, solo evalúa la señal con datos
 *  reales hasta el cierre más reciente. */
export async function calcularPesosActuales({ deployment, experimento }) {
  const payload = {
    ...experimento.config,
    codigo_senal: experimento.codigo_senal,
    codigo_comparacion: null,
    periodo_fin: hoyIso(),
    solo_pesos_actuales: true,
  };

  const provider = getComputeProvider();
  const job = await crearJobComputo({ sessionId: null, tipo: "paper_pesos_actuales", proveedor: provider.nombre });
  const inicio = Date.now();
  try {
    const envio = await provider.submitJob({ tipo: "backtest", payload });
    let estado = await provider.getJobStatus(envio.jobId);
    const limiteSondeoMs = 120_000;
    while (estado.estado === "CORRIENDO" && Date.now() - inicio < limiteSondeoMs) {
      await new Promise((r) => setTimeout(r, 3000));
      estado = await provider.getJobStatus(envio.jobId);
    }
    const duracionMs = Date.now() - inicio;
    const costoUsd = estado.costoUsd || 0;
    await cerrarJobComputo(job.id, { estado: estado.estado, duracionMs, costoUsd, error: estado.error });

    if (estado.estado !== "COMPLETADO" || !estado.resultado?.pesos_actuales) {
      return { ok: false, error: estado.error || estado.resultado?.nota || "El job no produjo pesos.", costoUsd };
    }

    const snapshot = await registrarSnapshotPesos({
      deploymentId: deployment.id,
      fechaPesos: estado.resultado.fecha_pesos,
      pesos: estado.resultado.pesos_actuales,
    });
    return { ok: true, snapshot, costoUsd };
  } catch (err) {
    await cerrarJobComputo(job.id, { estado: "ERROR", duracionMs: Date.now() - inicio, costoUsd: 0, error: err.message || String(err) });
    return { ok: false, error: `Excepción al enviar/sondear el job -- ${err.message || String(err)}.` };
  }
}

/** Puro cálculo, sin tocar ningún bróker: compara el peso objetivo del
 *  snapshot contra lo que el libro propio de AQR (nunca el portafolio
 *  entero de eToro) dice que ya está abierto, y propone qué operar para
 *  cerrar la diferencia. Umbral mínimo para no proponer micro-ajustes
 *  de ruido (el mismo principio que la "banda de rebalanceo" que varias
 *  hipótesis ya usan en su propia config). */
export async function generarPropuestas({ deployment, snapshot, umbralMinimoUsd = 50 }) {
  const abiertas = await listPosicionesAbiertas(deployment.id);
  const montoActualPorSymbol = new Map();
  for (const p of abiertas) {
    const signo = p.direccion === "sellShort" ? -1 : 1;
    montoActualPorSymbol.set(p.symbol, (montoActualPorSymbol.get(p.symbol) || 0) + signo * Number(p.monto_usd || 0));
  }

  const capital = Number(deployment.capital_asignado_usd);
  const simbolos = new Set([...Object.keys(snapshot.pesos), ...montoActualPorSymbol.keys()]);
  const propuestas = [];

  for (const symbol of simbolos) {
    const pesoObjetivo = snapshot.pesos[symbol] ?? 0;
    const montoObjetivo = pesoObjetivo * capital;
    const montoActual = montoActualPorSymbol.get(symbol) || 0;
    const diff = montoObjetivo - montoActual;

    if (Math.abs(diff) < umbralMinimoUsd) continue;

    if (montoObjetivo === 0 && montoActual !== 0) {
      // Cerrar del todo -- no es un "buy"/"sellShort" nuevo, es liquidar
      // la posición existente del libro propio de AQR.
      const propuesta = await crearPropuestaPosicion({
        deploymentId: deployment.id, snapshotId: snapshot.id, symbol, direccion: "close",
        montoUsd: Math.abs(montoActual),
        nota: `Cerrar -- peso objetivo pasó a 0 (antes ${montoActual > 0 ? "largo" : "corto"} $${Math.abs(montoActual).toFixed(2)}).`,
      });
      propuestas.push(propuesta);
    } else {
      const direccion = diff > 0 ? "buy" : "sellShort";
      const propuesta = await crearPropuestaPosicion({
        deploymentId: deployment.id, snapshotId: snapshot.id, symbol, direccion,
        montoUsd: Math.abs(diff),
        nota: `Ajuste: objetivo $${montoObjetivo.toFixed(2)} (peso ${(pesoObjetivo * 100).toFixed(1)}%), actual $${montoActual.toFixed(2)}.`,
      });
      propuestas.push(propuesta);
    }
  }

  return { ok: true, propuestas };
}

/* ------------------------------------------------------------
   SALVAGUARDA (stop-loss / circuit-breaker) -- agregada 2026-12-28 a
   pedido del usuario, informada por 5 papers reales encontrados vía
   DISCOVER (dominio stop-loss-risk-management, sesión 101). El patrón
   que se repite en esos papers: stop-loss como múltiplo de la
   volatilidad propia del activo (ATR), nunca un % fijo igual para
   todo, más un freno de portafolio (circuit breaker) separado de
   cualquier señal individual.

   Limitación honesta, confirmada en vivo por AQR-020 (DEVELOP se negó
   a simular un stop-loss intradía porque codigo_senal solo ve el
   cierre diario, nunca lo que pasa entre un cierre y el siguiente):
   este freno tampoco es intradía real. Se evalúa una vez por corrida
   (como mucho, una vez al día), comparando el ÚLTIMO CIERRE conocido
   contra el precio de entrada -- un freno periódico, no una orden de
   stop-loss de un bróker. Nunca ejecuta nada solo: solo crea
   propuestas de cierre (`crearPropuestaPosicion`, mismo mecanismo que
   `generarPropuestas`) que un humano aprueba igual que cualquier otra.

   Dos niveles, independientes entre sí:
   1. Por posición: si el precio se movió más de `stopLossAtrMultiplo`
      veces el ATR(14) del símbolo en contra desde que se abrió, se
      propone cerrar esa posición -- sin importar qué diga la señal.
   2. De portafolio: si el valor del libro propio de AQR cae más de
      `drawdownPortafolioMaximo` desde su máximo histórico
      (`pico_valor_usd`), se propone cerrar TODO lo abierto y el
      deployment se pausa (ACTIVA -> PAUSADA) -- no se reactiva solo,
      necesita que un humano lo revise y lo reactive a mano.

   Se llama con el mismo patrón manual que el resto de Fase 4
   (`calcularPesosDeploymentId` / `generarPropuestasDeploymentId`):
   evaluarSalvaguardasDeploymentId, antes de pedir nuevas propuestas. */
export async function evaluarSalvaguardas({ deployment, stopLossAtrMultiplo = 2, drawdownPortafolioMaximo = 0.15 }) {
  const abiertas = await listPosicionesAbiertas(deployment.id);
  const capital = Number(deployment.capital_asignado_usd);
  const posiciones = [];
  const propuestasCierre = [];
  let valorLibroUsd = 0;
  let efectivoNoDesplegado = capital;

  for (const p of abiertas) {
    const signo = p.direccion === "sellShort" ? -1 : 1;
    const montoEntrada = Math.abs(Number(p.monto_usd || 0));
    efectivoNoDesplegado -= montoEntrada;

    if (p.precio_entrada == null) {
      // Posición de antes de esta capa (nunca se registró su precio de
      // entrada) -- no hay forma honesta de medir cuánto se movió en
      // contra sin inventar un precio base, así que se cuenta al valor
      // de entrada (ni gana ni pierde en este chequeo) y se avisa.
      valorLibroUsd += montoEntrada;
      posiciones.push({ symbol: p.symbol, evaluado: false, razon: "Sin precio_entrada registrado (posición anterior a esta capa) -- no se puede evaluar stop-loss." });
      continue;
    }

    const velas = await fetchDailyCandlesRange(p.symbol, "3mo");
    if (!velas || velas.length < 15) {
      valorLibroUsd += montoEntrada;
      posiciones.push({ symbol: p.symbol, evaluado: false, razon: `Sin datos de mercado suficientes para ${p.symbol} hoy -- no se evaluó.` });
      continue;
    }

    const precioEntrada = Number(p.precio_entrada);
    const precioActual = velas[velas.length - 1].close;
    const retornoPct = (precioActual - precioEntrada) / precioEntrada;
    const pnlUsd = signo * retornoPct * montoEntrada;
    valorLibroUsd += montoEntrada + pnlUsd;

    const atr = calcularATR(velas, 14);
    if (!atr || atr <= 0) {
      posiciones.push({ symbol: p.symbol, evaluado: false, pnlUsd, razon: "ATR no disponible hoy -- se contabilizó el valor pero no se evaluó el freno por posición." });
      continue;
    }

    const movimientoEnContraAtr = signo > 0 ? (precioEntrada - precioActual) / atr : (precioActual - precioEntrada) / atr;
    const disparado = movimientoEnContraAtr >= stopLossAtrMultiplo;

    if (disparado) {
      const propuesta = await crearPropuestaPosicion({
        deploymentId: deployment.id, snapshotId: p.snapshot_id, symbol: p.symbol, direccion: "close",
        montoUsd: montoEntrada,
        nota: `SALVAGUARDA (stop-loss): ${p.symbol} se movió ${movimientoEnContraAtr.toFixed(2)}x su ATR(14) en contra desde la entrada ($${precioEntrada.toFixed(2)} -> $${precioActual.toFixed(2)}), cruzó el límite de ${stopLossAtrMultiplo}x. Cierre defensivo, independiente de la señal.`,
      });
      propuestasCierre.push(propuesta);
    }
    posiciones.push({ symbol: p.symbol, evaluado: true, disparado, pnlUsd, movimientoEnContraAtr, atr });
  }

  valorLibroUsd += efectivoNoDesplegado;
  const pico = await actualizarPicoDeployment(deployment.id, valorLibroUsd);
  const drawdownActual = pico > 0 ? (pico - valorLibroUsd) / pico : 0;
  const disparadoPortafolio = drawdownActual >= drawdownPortafolioMaximo;

  if (disparadoPortafolio) {
    for (const p of abiertas) {
      if (propuestasCierre.some((c) => c.symbol === p.symbol)) continue;
      const propuesta = await crearPropuestaPosicion({
        deploymentId: deployment.id, snapshotId: p.snapshot_id, symbol: p.symbol, direccion: "close",
        montoUsd: Math.abs(Number(p.monto_usd || 0)),
        nota: `SALVAGUARDA (circuit breaker de portafolio): el libro cayó ${(drawdownActual * 100).toFixed(1)}% desde su máximo ($${pico.toFixed(2)}), cruzó el límite de ${(drawdownPortafolioMaximo * 100).toFixed(0)}%. Se propone cerrar todo y se pausó el deployment.`,
      });
      propuestasCierre.push(propuesta);
    }
    await actualizarEstadoPaperDeployment(deployment.id, "PAUSADA");
    await registrarAprendizaje({
      sessionId: null, hypothesisId: deployment.hypothesis_id, tipo: "hallazgo_negativo",
      contenido: `Deployment #${deployment.id}: circuit breaker de portafolio disparado (drawdown ${(drawdownActual * 100).toFixed(1)}% desde el máximo de $${pico.toFixed(2)}) -- pausado, necesita revisión humana.`,
    });
  }

  return {
    ok: true,
    posiciones,
    propuestasCierre,
    frenoPortafolio: { disparado: disparadoPortafolio, drawdownActual, pico, valorLibroUsd },
  };
}
