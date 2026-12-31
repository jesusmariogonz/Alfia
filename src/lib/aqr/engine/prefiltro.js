/* ============================================================
   Prefiltro de fuentes, sin IA: descarta las que piden datos que AQR no
   tiene (o que no tratan de mercados) antes de gastar una llamada de
   HYPOTHESIZE. A propósito es angosto y mira casi solo el TÍTULO: un
   falso descarte cuesta una idea, un falso aprobado solo unos centavos
   (HYPOTHESIZE lo vuelve a revisar). Módulo puro.
   ============================================================ */

const REGLAS = [
  ["trata de seguros, no de mercados", "titulo", /\b(?<!portfolio )(re)?insurance\b|\bactuarial\b|\bseguros?\b|reaseguro/i],
  ["requiere datos intradía de alta frecuencia", "titulo", /intra[- ]?day|intradía|high[- ]frequency|tick[- ](level|data|by)/i],
  ["requiere datos de opciones", "titulo", /implied volatility surface|\boption(s)? (pricing|market|chain)|\bshort[- ]put\b|covered call|\bopciones\b/i],
  ["requiere el libro de órdenes", "todo", /limit[- ]order[- ]book|\border book\b|libro de órdenes/i],
  ["requiere el libro de órdenes", "titulo", /order[- ]flow|market[- ]making/i],
];

/** Devuelve el motivo del descarte, o null si la fuente merece revisión.
 *  Las fuentes internas del sitio nunca se filtran. */
export function motivoDescarteSinIA(fuente) {
  if (fuente?.tipo === "otro") return null;
  const titulo = fuente?.titulo || "";
  const todo = `${titulo} ${fuente?.resumen || ""}`;
  const regla = REGLAS.find(([, donde, re]) => re.test(donde === "titulo" ? titulo : todo));
  return regla ? regla[0] : null;
}

/** Alterna pendiente, nueva, pendiente, nueva...: se vacía lo atrasado sin
 *  dejar de seguir la dirección que pidió DECIDE para las nuevas. */
export function intercalar(pendientes, nuevas) {
  const salida = [];
  for (let i = 0; i < Math.max(pendientes.length, nuevas.length); i++) {
    if (pendientes[i]) salida.push(pendientes[i]);
    if (nuevas[i]) salida.push(nuevas[i]);
  }
  return salida;
}

/** Puntaje (0-10) por debajo del cual una fuente no se intenta. */
export const PUNTAJE_MINIMO = 4;

/** Ordena la cola por puntaje y varía el tema. A una familia que ya salió en 2
 *  o más de las últimas hipótesis se le restan puntos, y entre las primeras
 *  `n` no se repite familia mientras haya otra. Las fuentes sin puntaje (falló
 *  la llamada, o las pegó el usuario) no se descartan. */
export function ordenarCola(fuentes, familiasRecientes = [], n = 3) {
  const peso = (f) => {
    const base = f.puntaje ?? PUNTAJE_MINIMO;
    const repetida = f.familia && familiasRecientes.filter((x) => x === f.familia).length >= 2;
    return base - (repetida ? 3 : 0);
  };
  const orden = fuentes
    .filter((f) => f.licencia?.startsWith("Buzón") || f.puntaje == null || f.puntaje >= PUNTAJE_MINIMO)
    .sort((a, b) => peso(b) - peso(a));
  const primeras = [];
  const resto = [];
  for (const f of orden) {
    const repetida = f.familia && primeras.some((p) => p.familia === f.familia);
    (primeras.length < n && !repetida ? primeras : resto).push(f);
  }
  return [...primeras, ...resto];
}
