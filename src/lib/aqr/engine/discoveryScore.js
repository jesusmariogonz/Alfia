/* Discovery Score: puntaje preliminar 0-100 de una hipótesis. Sirve para
   priorizar qué investigar; no dice que una estrategia sea rentable.
   Módulo puro. */

export const PESOS = {
  evidencia: 20,
  plausibilidad: 20,
  novedad: 15,
  benchmark: 15,
  datos: 10,
  persistencia: 10,
  costos: 10,
};

const CAMPOS_FICHA = ["autores", "anio", "metodologia", "mercado_probado", "limitaciones", "replicacion", "variable_explicativa", "adaptacion", "diferencias", "en_contra"];

/** Total ponderado (0-100) o null si falta alguna dimensión: un puntaje
 *  incompleto no se rellena con supuestos. */
export function puntajeTotal(dimensiones) {
  let total = 0;
  for (const [nombre, peso] of Object.entries(PESOS)) {
    const v = dimensiones?.[nombre];
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    total += (Math.min(100, Math.max(0, v)) * peso) / 100;
  }
  return Math.round(total);
}

/** Lo que devolvió el modelo, limpio y acotado, para guardarlo. */
export function armarFicha(parsed) {
  const dimensiones = {};
  for (const nombre of Object.keys(PESOS)) {
    const v = parsed?.evaluacion?.[nombre];
    if (typeof v === "number" && Number.isFinite(v)) dimensiones[nombre] = Math.round(Math.min(100, Math.max(0, v)));
  }
  const ficha = { dimensiones, puntaje: puntajeTotal(dimensiones) };
  for (const campo of CAMPOS_FICHA) {
    const v = parsed?.ficha?.[campo];
    const texto = typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "";
    ficha[campo] = texto && !/^(null|n\/a|unknown|not stated)$/i.test(texto) ? texto.slice(0, 500) : null;
  }
  return ficha;
}
