/* ============================================================
   BUZÓN — una publicación que el usuario pega a mano (foro, red social,
   blog) se evalúa igual que cualquier fuente de DISCOVER: HYPOTHESIZE
   decide si hay una regla testeable y, si la hay, queda en PROPOSED para
   que el ciclo normal la tome. El texto es de terceros: se guarda para
   trazabilidad pero nunca se muestra ni se publica (ver db.js).
   ============================================================ */

import {
  registrarFuente, registrarVeredictoFuente, registrarAprendizaje, contarHipotesisPorEstado,
  obtenerResumenHipotesisPasadas, listResearchDecisions,
} from "@/lib/aqr/db";
import { formularHipotesis } from "./hypothesize";

export const LICENCIA_BUZON = "Buzón — texto de terceros aportado por el usuario; uso interno, no se publica";
const MAXIMO_CARACTERES = 8000;

export async function evaluarPublicacion({ texto, url }) {
  const limpio = String(texto || "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[correo omitido]")
    .trim()
    .slice(0, MAXIMO_CARACTERES);
  if (limpio.length < 80) return { ok: false, error: "Pega al menos un par de frases de la publicación." };

  const fuente = await registrarFuente({
    sessionId: null,
    titulo: `Buzón: ${limpio.replace(/\s+/g, " ").slice(0, 70)}`,
    url: /^https?:\/\//.test(String(url || "").trim()) ? String(url).trim() : null,
    tipo: "otro",
    licencia: LICENCIA_BUZON,
    resumen: limpio,
  });

  const conteo = await contarHipotesisPorEstado();
  const [ultimaDecision] = await listResearchDecisions(1);
  const r = await formularHipotesis({
    sessionId: null,
    fuente,
    siguienteNumero: Object.values(conteo).reduce((a, b) => a + b, 0) + 1,
    hipotesisPasadas: await obtenerResumenHipotesisPasadas(),
    ultimaDecision: ultimaDecision || null,
  });
  // Un error del proveedor no es un veredicto: la fuente queda pendiente y
  // el ciclo la reintenta.
  if (!r.ok) return { ok: false, error: r.error, costoUsd: r.costoUsd || 0 };

  await registrarVeredictoFuente(fuente.id, { viable: r.viable, razon: r.razon });
  await registrarAprendizaje({
    sessionId: null,
    hypothesisId: r.hipotesis?.id ?? null,
    tipo: "nota",
    contenido: r.viable
      ? `${r.hipotesis.codigo}: registrada desde el buzón. Queda en PROPOSED.`
      : `Fuente "${fuente.titulo}" no derivó en hipótesis testeable: ${r.razon}`,
  });
  return { ok: true, viable: r.viable, razon: r.razon, hipotesis: r.hipotesis || null, costoUsd: r.costoUsd || 0 };
}
