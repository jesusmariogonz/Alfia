/* ============================================================
   OBSERVACIÓN -- seguir con precios nuevos una hipótesis que ya aprobó con
   datos no vistos. Sin órdenes, sin bróker: corre el código congelado y anota
   sus pesos objetivo de cada sesión CERRADA. A los MESES_OBSERVACION corre la
   segunda confirmación, sobre una ventana que no se solapa con la primera.
   Pasar a papel con operaciones sigue exigiendo el perfil DEPLOYMENT.
   ============================================================ */

import { getComputeProvider } from "@/lib/aqr/compute";
import {
  listObservaciones, registrarPesosObservacion, cerrarObservacion, crearJobComputo, cerrarJobComputo,
  obtenerExperimentoCompletoPorId, registrarAprendizaje,
} from "@/lib/aqr/db";
import { confirmarOutOfSample } from "./confirmarOos";

export const MESES_OBSERVACION = 6;

/** Hora de Nueva York: la última sesión que ya cerró y el `periodo_fin`
 *  (exclusivo en Yahoo) que la incluye sin traer una barra a medias. */
export function ultimaSesionCerrada(ahora = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(ahora).map((p) => [p.type, p.value]));
  const dia = new Date(`${partes.year}-${partes.month}-${partes.day}T00:00:00Z`);
  const sumar = (d, n) => new Date(d.getTime() + n * 86400000);
  // 17:00 de NY: una hora después del cierre, con la barra ya publicada.
  let sesion = Number(partes.hour) >= 17 ? dia : sumar(dia, -1);
  while ([0, 6].includes(sesion.getUTCDay())) sesion = sumar(sesion, -1);
  return { fecha: sesion.toISOString().slice(0, 10), fin: sumar(sesion, 1).toISOString().slice(0, 10), hoy: dia.toISOString().slice(0, 10) };
}

async function pedirPesos(experimento, fin, sessionId) {
  const provider = getComputeProvider();
  const job = await crearJobComputo({ sessionId, tipo: "observacion", proveedor: provider.nombre });
  const inicio = Date.now();
  let estado;
  try {
    const envio = await provider.submitJob({
      tipo: "backtest",
      payload: { ...experimento.config, codigo_senal: experimento.codigo_senal, periodo_fin: fin, solo_pesos_actuales: true },
    });
    estado = await provider.getJobStatus(envio.jobId);
    while (estado.estado === "CORRIENDO" && Date.now() - inicio < 40_000) {
      await new Promise((r) => setTimeout(r, 3000));
      estado = await provider.getJobStatus(envio.jobId);
    }
  } catch (err) {
    estado = { estado: "ERROR", error: err.message || String(err) };
  }
  const terminado = estado.estado === "COMPLETADO";
  await cerrarJobComputo(job.id, {
    estado: terminado ? "COMPLETADO" : "ERROR", duracionMs: Date.now() - inicio, costoUsd: estado.costoUsd || 0,
    error: terminado ? null : estado.error || "Sin respuesta a tiempo.",
  });
  return estado;
}

/** @param {{sessionId: number, segundosUsados: () => number}} args */
export async function registrarObservaciones({ sessionId, segundosUsados }) {
  const activas = (await listObservaciones()).filter((o) => o.estado === "ACTIVA");
  const { fecha, fin } = ultimaSesionCerrada();
  const hechas = [];
  for (const o of activas) {
    // Cada paso puede tardar: solo si todavía cabe en el tiempo de la función.
    if (segundosUsados() > 220) break;
    const experimento = await obtenerExperimentoCompletoPorId(o.experiment_id);
    if (!experimento?.codigo_senal) continue;

    const vence = new Date(`${o.inicio}T00:00:00Z`);
    vence.setUTCMonth(vence.getUTCMonth() + MESES_OBSERVACION);
    if (new Date(`${fecha}T00:00:00Z`) >= vence && segundosUsados() < 100) {
      const desde = new Date(new Date(`${o.inicio}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
      const r = await confirmarOutOfSample({ experimento, desde });
      if (r.ok && r.confirmacion?.veredicto !== "SIN_DATOS") {
        await cerrarObservacion(o.id);
        await registrarAprendizaje({
          sessionId, hypothesisId: o.hypothesis_id, tipo: "nota",
          contenido: `${o.codigo}: segunda confirmación tras observar desde ${o.inicio}: ${r.confirmacion.veredicto}.`,
        });
        hechas.push({ codigo: o.codigo, confirmacion: r.confirmacion.veredicto });
        continue;
      }
    }

    if (o.ultima_fecha && o.ultima_fecha >= fecha) continue;
    const estado = await pedirPesos(experimento, fin, sessionId);
    const recientes = estado.resultado?.pesos_recientes;
    if (!recientes) {
      hechas.push({ codigo: o.codigo, error: estado.error || estado.resultado?.nota || "Sin pesos." });
      continue;
    }
    // Desde el inicio de la observación; la fecha de anotación (created_at)
    // distingue lo anotado al día de lo completado después.
    const nuevas = Object.entries(recientes).filter(([f]) => f >= o.inicio && f <= fecha);
    for (const [f, pesos] of nuevas) await registrarPesosObservacion({ observacionId: o.id, fecha: f, pesos });
    hechas.push({ codigo: o.codigo, hasta: nuevas.at(-1)?.[0] || null });
  }
  return { ok: hechas.every((h) => !h.error), activas: activas.length, hechas };
}
