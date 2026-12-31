/* ============================================================
   Proveedor de cómputo Modal — implementación real de la Compute
   Provider Interface (ver index.js para el contrato que ambos
   proveedores cumplen).
   ------------------------------------------------------------
   No requiere el SDK ni el CLI de Modal desde este lado: habla por HTTP
   con el web endpoint que expone compute/modal/app.py una vez
   desplegado (`modal deploy compute/modal/app.py`). Mientras
   MODAL_ENDPOINT_URL no esté configurado, `disponible` es false y el
   Research Engine debe usar el proveedor mock en su lugar — ver
   docs/aqr/04-compute-provider.md para los pasos exactos de activación.

   Contrato de red (lo implementa compute/modal/app.py):
     POST {MODAL_ENDPOINT_URL}/submit   body: {tipo, payload}
       → { jobId, estado }
     GET  {MODAL_ENDPOINT_URL}/status?jobId=...
       → { jobId, estado, resultado, error, duracionMs, costoUsd }
   Autenticación: header "Authorization: Bearer {MODAL_WEBHOOK_SECRET}",
   validado dentro del propio endpoint de Modal (no es un token de la
   cuenta de Modal — es un secreto compartido que tú defines).
   ============================================================ */

export const nombre = "modal";

export const disponible = Boolean(process.env.MODAL_ENDPOINT_URL);

function baseUrl() {
  const url = process.env.MODAL_ENDPOINT_URL;
  if (!url) {
    throw new Error(
      "MODAL_ENDPOINT_URL no está configurado — Modal no está activado todavía. " +
      "Ver docs/aqr/04-compute-provider.md para los pasos de activación."
    );
  }
  return url.replace(/\/$/, "");
}

function headers() {
  const secret = process.env.MODAL_WEBHOOK_SECRET;
  return {
    "Content-Type": "application/json",
    ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
  };
}

/** @param {{tipo: string, payload: object}} job */
export async function submitJob(job) {
  const res = await fetch(`${baseUrl()}/submit`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(job),
  });
  if (!res.ok) {
    throw new Error(`Modal /submit respondió ${res.status}: ${await res.text().catch(() => "")}`);
  }
  return res.json();
}

/** @param {string} jobId */
export async function getJobStatus(jobId) {
  const res = await fetch(`${baseUrl()}/status?jobId=${encodeURIComponent(jobId)}`, {
    headers: headers(),
  });
  if (!res.ok) {
    throw new Error(`Modal /status respondió ${res.status}: ${await res.text().catch(() => "")}`);
  }
  return res.json();
}

export async function cancelJob(jobId) {
  const res = await fetch(`${baseUrl()}/cancel`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ jobId }),
  });
  return res.ok ? res.json() : { ok: false };
}
