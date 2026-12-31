/* ============================================================
   CONFIRMAR OOS — Fase 2 del roadmap de aplicación real a mercados.
   ------------------------------------------------------------
   DESIGN nunca deja que periodo_fin entre a los últimos
   MESES_RESERVADOS_OOS meses (ver lib/aqr/engine/design.js) -- ese
   tramo final existe para esto: re-correr el MISMO código de señal (y
   de comparación, si la hipótesis lo exige) ya congelado de un
   experimento, con el lookback completo que necesita para calcular su
   señal, pero puntuado SOLO sobre el tramo que nunca existió cuando se
   diseñó ni cuando corrió el backtest original.

   No es un backtest nuevo, no es un rediseño, no ajusta nada: es la
   pregunta más simple y más dura de todas -- ¿el mismo código, sin
   tocar un solo parámetro, se sostiene en datos genuinamente nunca
   vistos? El umbral aquí es deliberadamente más laxo que el del
   backtest original (ver nota en el código de abajo): una ventana de
   ~1 año no tiene el poder estadístico para exigirle DSR/placebo con
   la misma vara que 10-15 años de historia -- se pide que la dirección
   se sostenga y que el resultado no sea claramente negativo, no una
   re-validación completa.
   ============================================================ */

import { getComputeProvider } from "@/lib/aqr/compute";
import { crearJobComputo, cerrarJobComputo, registrarConfirmacionOos } from "@/lib/aqr/db";

function hoyIso() {
  return new Date().toISOString().slice(0, 10);
}

function diaSiguiente(fechaIso) {
  const d = new Date(`${fechaIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** @param {{experimento: object}} args */
export async function confirmarOutOfSample({ experimento, desde = null }) {
  if (!experimento.codigo_senal) {
    return { ok: false, error: "El experimento no tiene codigo_senal aceptado -- no hay nada que confirmar." };
  }
  const periodoFinOriginal = experimento.config?.periodo_fin;
  if (!periodoFinOriginal) {
    return { ok: false, error: "El experimento no tiene periodo_fin en su config." };
  }

  // `desde` (observación): ventana nueva, posterior a cualquier confirmación
  // anterior, y con la vara estricta: ganar y placebo <= 0.10.
  const evaluarDesde = desde || diaSiguiente(periodoFinOriginal);
  const hoy = hoyIso();
  if (evaluarDesde >= hoy) {
    return { ok: false, error: `No hay ventana reservada que confirmar todavía: periodo_fin original (${periodoFinOriginal}) está a menos de un día de hoy.` };
  }

  const payload = {
    ...experimento.config,
    codigo_senal: experimento.codigo_senal,
    codigo_comparacion: experimento.codigo_comparacion || null,
    periodo_fin: hoy,
    evaluar_desde: evaluarDesde,
    // La confirmación no es un ensayo más de los que el DSR del backtest
    // original debe corregir -- es otra pregunta, sobre otra muestra.
    n_pruebas_dsr: 1,
  };

  const provider = getComputeProvider();
  const job = await crearJobComputo({ sessionId: null, tipo: "confirmacion_oos", proveedor: provider.nombre });
  const inicio = Date.now();

  try {
    const envio = await provider.submitJob({ tipo: "backtest", payload });
    let estado = await provider.getJobStatus(envio.jobId);
    const limiteSondeoMs = 150_000;
    while (estado.estado === "CORRIENDO" && Date.now() - inicio < limiteSondeoMs) {
      await new Promise((r) => setTimeout(r, 3000));
      estado = await provider.getJobStatus(envio.jobId);
    }

    const duracionMs = Date.now() - inicio;
    const costoUsd = estado.costoUsd || 0;
    await cerrarJobComputo(job.id, { estado: estado.estado, duracionMs, costoUsd, error: estado.error });

    if (estado.estado === "CORRIENDO") {
      return { ok: false, error: `El job (${envio.jobId}) seguía corriendo tras ${Math.round(limiteSondeoMs / 1000)}s de sondeo -- no se forzó un resultado.`, costoUsd };
    }

    if (estado.estado !== "COMPLETADO" || !estado.resultado?.metricas) {
      const confirmacion = await registrarConfirmacionOos({
        experimentId: experimento.id, periodoDesde: evaluarDesde, periodoHasta: hoy,
        metricas: null, veredicto: "SIN_DATOS",
        error: estado.error || estado.resultado?.nota || "El job no produjo métricas.",
      });
      return { ok: true, confirmacion, costoUsd };
    }

    const m = estado.resultado.metricas;
    const direccionCoincide = m.signo_observado === m.direccion_esperada;
    const resultadoNoClaramenteNegativo = m.sharpe_sin_ajustar > -0.1;
    const estricta = !desde || (m.sharpe_sin_ajustar > 0 && m.placebo_p_valor <= 0.10);
    const veredicto = direccionCoincide && resultadoNoClaramenteNegativo && estricta ? "SE_SOSTIENE" : "NO_SE_SOSTIENE";

    const confirmacion = await registrarConfirmacionOos({
      experimentId: experimento.id, periodoDesde: evaluarDesde, periodoHasta: hoy,
      metricas: m, veredicto,
    });
    return { ok: true, confirmacion, costoUsd };
  } catch (err) {
    await cerrarJobComputo(job.id, { estado: "ERROR", duracionMs: Date.now() - inicio, costoUsd: 0, error: err.message || String(err) });
    return { ok: false, error: `Excepción al enviar/sondear el job de confirmación -- ${err.message || String(err)}.` };
  }
}
