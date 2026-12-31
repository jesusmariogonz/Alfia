/* ============================================================
   Proveedor de cómputo SIMULADO (mock).
   ------------------------------------------------------------
   Prueba que la Compute Provider Interface funciona de punta a punta
   (enviar job → consultar estado → leer resultado) sin depender de
   ninguna cuenta externa. NUNCA produce una métrica de backtest: según
   lo pedido explícitamente, una prueba de interfaz no se presenta como
   un resultado real. `metricas` siempre viene vacía/null y `simulado`
   siempre en true — la interfaz debe mostrar esto como SIMULADO, nunca
   como un hallazgo.
   ============================================================ */

export const nombre = "mock";
export const disponible = true;

/** @param {{tipo: string, payload: object}} job */
export async function submitJob(job) {
  // Pequeño retraso para que la UI pueda mostrar un estado "CORRIENDO"
  // real si lo consulta de inmediato, en vez de resolver siempre en 0ms.
  await new Promise((r) => setTimeout(r, 300));
  return {
    jobId: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    estado: "COMPLETADO",
    simulado: true,
  };
}

/** @param {string} jobId */
export async function getJobStatus(jobId) {
  return {
    jobId,
    estado: "COMPLETADO",
    simulado: true,
    resultado: {
      simulado: true,
      nota:
        "Resultado simulado — prueba de que la Compute Provider Interface funciona (enviar/consultar/leer). " +
        "No es un backtest real: no hay cuenta de Modal configurada todavía. Ninguna métrica fue calculada.",
      metricas: null,
    },
    error: null,
    duracionMs: 300,
    costoUsd: 0,
  };
}

export async function cancelJob() {
  return { ok: true };
}
