/* ============================================================
   Líneas de versiones: una hipótesis puede tener una versión hija que
   cambia algo concreto y vuelve a pasar por DESIGN → VALIDATE. DECIDE
   propone continuar; los frenos están aquí y en código, no en el prompt:
   tope de versiones por línea, una sola versión en curso, mismo universo,
   periodo y costos que la anterior, y una línea que ya usó su
   confirmación fuera de muestra queda cerrada. Cada versión cuenta como
   una prueba más para el DSR. Módulo puro.
   ============================================================ */

export const MAX_VERSIONES = 5;

const TERMINADAS = ["VALIDATED", "REJECTED", "MIXED", "INCONCLUSIVE"];

/** Lo que una versión hereda tal cual: si cambiaran, no se sabría si el
 *  resultado mejoró por la idea o por haber elegido otros datos. */
export const CLAVES_HEREDADAS = ["universo", "periodo_inicio", "periodo_fin", "frecuencia", "costo_transaccion_pct", "slippage_pct"];

/** @param filas todas las hipótesis: {id, codigo, estado, parent_id, oos} */
export function lineasContinuables(filas) {
  const porId = new Map(filas.map((f) => [f.id, f]));
  const raiz = (f) => (f.parent_id && porId.has(f.parent_id) ? raiz(porId.get(f.parent_id)) : f.id);
  const lineas = new Map();
  for (const f of filas) {
    const r = raiz(f);
    lineas.set(r, [...(lineas.get(r) || []), f]);
  }
  const hayVersionEnCurso = filas.some((f) => f.parent_id && !TERMINADAS.includes(f.estado));
  if (hayVersionEnCurso) return [];
  const salida = [];
  for (const versiones of lineas.values()) {
    const ultima = versiones.reduce((a, b) => (b.id > a.id ? b : a));
    if (versiones.length >= MAX_VERSIONES || versiones.some((v) => v.oos) || !TERMINADAS.includes(ultima.estado)) continue;
    salida.push({ ...ultima, versiones: versiones.length });
  }
  return salida;
}

/** La propuesta de DECIDE solo vale si nombra una candidata y dice qué
 *  cambia y por qué. */
export function validarContinuacion(propuesta, candidatas) {
  const padre = candidatas.find((c) => c.codigo === propuesta?.codigo);
  const cambio = typeof propuesta?.cambio === "string" ? propuesta.cambio.trim() : "";
  const razon = typeof propuesta?.razon === "string" ? propuesta.razon.trim() : "";
  return padre && cambio && razon ? { padre, cambio, razon } : null;
}

export function codigoDeVersion(codigoPadre, version) {
  return `${codigoPadre.replace(/\.v\d+$/, "")}.v${version}`;
}

/** Líneas que DECIDE puede EXTENDER -- distinto de `continuar`: esa es
 *  para refinar una idea que TODAVÍA no se prueba de verdad (un solo
 *  cambio de parámetro, antes de confiar en ella); esta es para
 *  construir sobre un mecanismo YA VALIDATED, agregando una variable o
 *  predictor genuinamente nuevo (ej. "agregar semivarianza realizada
 *  como predictor adicional en el mismo HAR de AQR-056"), no solo
 *  ajustar un número. Por eso el filtro exige VALIDATED en vez de
 *  "cualquier estado terminal sin OOS" -- nunca tiene sentido extender
 *  algo que ya se rechazó o quedó a medias; para eso está `continuar`.
 *  Comparte el mismo freno de una sola versión en curso a la vez en
 *  TODO el laboratorio (ver `hayVersionEnCurso` en lineasContinuables),
 *  para no acumular dos líneas de versión abiertas en paralelo. */
export function lineasExtendibles(filas) {
  const porId = new Map(filas.map((f) => [f.id, f]));
  const raiz = (f) => (f.parent_id && porId.has(f.parent_id) ? raiz(porId.get(f.parent_id)) : f.id);
  const lineas = new Map();
  for (const f of filas) {
    const r = raiz(f);
    lineas.set(r, [...(lineas.get(r) || []), f]);
  }
  const hayVersionEnCurso = filas.some((f) => f.parent_id && !TERMINADAS.includes(f.estado));
  if (hayVersionEnCurso) return [];
  const salida = [];
  for (const versiones of lineas.values()) {
    const ultima = versiones.reduce((a, b) => (b.id > a.id ? b : a));
    if (versiones.length >= MAX_VERSIONES || ultima.estado !== "VALIDATED") continue;
    salida.push({ ...ultima, versiones: versiones.length });
  }
  return salida;
}

/** La propuesta de DECIDE solo vale si nombra una candidata validada y
 *  dice qué variable/predictor nuevo agrega y por qué. */
export function validarExtension(propuesta, candidatas) {
  const padre = candidatas.find((c) => c.codigo === propuesta?.codigo);
  const extension = typeof propuesta?.extension === "string" ? propuesta.extension.trim() : "";
  const razon = typeof propuesta?.razon === "string" ? propuesta.razon.trim() : "";
  return padre && extension && razon ? { padre, extension, razon } : null;
}
