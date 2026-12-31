/* ============================================================
   Compute Provider Interface — selector de proveedor.
   ------------------------------------------------------------
   El Research Engine y el Learning Engine SOLO hablan con lo que
   devuelve `getComputeProvider()`, nunca importan `mock.js` o
   `modal.js` directamente. Así, cambiar de proveedor (o agregar uno
   nuevo — AWS Batch, Railway, lo que sea) es implementar este mismo
   contrato en un archivo nuevo y agregarlo abajo, sin tocar
   lib/aqr/engine/*.

   Contrato que todo proveedor debe cumplir:
     nombre: string
     disponible: boolean          — false si falta configuración (nunca lanza al importar)
     submitJob(job): Promise<{jobId, estado}>
     getJobStatus(jobId): Promise<{jobId, estado, resultado, error, duracionMs, costoUsd}>
     cancelJob(jobId): Promise<{ok}>

   Selección: AQR_COMPUTE_PROVIDER=modal activa Modal explícitamente; si
   no está configurada o Modal no está disponible (sin
   MODAL_ENDPOINT_URL), cae a mock — nunca falla por falta de proveedor,
   siempre hay algo con qué probar la tubería.
   ============================================================ */

import * as mock from "./mock";
import * as modal from "./modal";

const PROVEEDORES = { mock, modal };

export function getComputeProvider() {
  const pedido = process.env.AQR_COMPUTE_PROVIDER || "mock";
  const candidato = PROVEEDORES[pedido];
  if (candidato && candidato.disponible) return candidato;
  if (pedido !== "mock") {
    // Se pidió un proveedor real pero no está configurado — no se cae
    // en silencio: quien llama debe saber que corrió en mock.
    return { ...mock, advertencia: `Se pidió "${pedido}" pero no está disponible (ver docs/aqr/04-compute-provider.md); usando mock.` };
  }
  return mock;
}

export function listarProveedores() {
  return Object.values(PROVEEDORES).map((p) => ({ nombre: p.nombre, disponible: p.disponible }));
}
