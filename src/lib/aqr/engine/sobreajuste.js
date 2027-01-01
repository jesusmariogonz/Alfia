/* Medidas calculadas sobre los rendimientos diarios guardados de cada
   backtest: PBO (CSCV), intervalo bootstrap del Sharpe y estabilidad por
   régimen. Son evidencia adicional; no cambian veredictos. Módulo puro. */

const POR_ANIO = 252;

function sharpeDe(suma, suma2, n) {
  if (n < 2) return null;
  const media = suma / n;
  const varianza = (suma2 - n * media * media) / (n - 1);
  return varianza > 1e-18 ? (media / Math.sqrt(varianza)) * Math.sqrt(POR_ANIO) : null;
}

export function sharpeAnual(r) {
  let s = 0, s2 = 0;
  for (const v of r) { s += v; s2 += v * v; }
  return sharpeDe(s, s2, r.length);
}

function combinaciones(n, k) {
  const out = [];
  const actual = [];
  (function elegir(desde) {
    if (actual.length === k) return void out.push([...actual]);
    for (let i = desde; i <= n - (k - actual.length); i++) {
      actual.push(i);
      elegir(i + 1);
      actual.pop();
    }
  })(0);
  return out;
}

/** Probabilidad de sobreajuste (Bailey et al., CSCV): de todas las formas de
 *  partir la historia en mitad "para elegir" y mitad "para comprobar", en qué
 *  fracción la mejor de la primera queda por debajo de la mediana en la
 *  segunda. `matriz[j]` son los rendimientos de la estrategia j, alineados. */
export function pboCscv(matriz, bloques = 10) {
  const n = matriz.length;
  const T = matriz[0]?.length ?? 0;
  if (n < 5 || T < bloques * 20) return null;
  const largo = Math.floor(T / bloques);
  const sumas = matriz.map((r) =>
    Array.from({ length: bloques }, (_, b) => {
      let s = 0, s2 = 0;
      for (let i = b * largo; i < (b + 1) * largo; i++) { s += r[i]; s2 += r[i] * r[i]; }
      return [s, s2];
    })
  );
  const sharpeEn = (j, cuales) => {
    let s = 0, s2 = 0;
    for (const b of cuales) { s += sumas[j][b][0]; s2 += sumas[j][b][1]; }
    return sharpeDe(s, s2, cuales.length * largo) ?? 0;
  };
  const particiones = combinaciones(bloques, bloques / 2);
  let debajo = 0;
  for (const dentro of particiones) {
    const fuera = [...Array(bloques).keys()].filter((b) => !dentro.includes(b));
    let mejor = 0, valor = -Infinity;
    for (let j = 0; j < n; j++) {
      const v = sharpeEn(j, dentro);
      if (v > valor) { valor = v; mejor = j; }
    }
    const despues = matriz.map((_, j) => sharpeEn(j, fuera));
    const rango = despues.filter((v) => v < despues[mejor]).length / (n - 1);
    if (rango < 0.5) debajo += 1;
  }
  return { pbo: debajo / particiones.length, estrategias: n, dias: largo * bloques, particiones: particiones.length };
}

/** Alinea series {dates, strategy} a una ventana común de días hábiles. Entran
 *  las que cubren la ventana completa. */
export function alinear(series) {
  if (series.length < 5) return null;
  const inicios = series.map((s) => s.dates[0]).sort();
  const finales = series.map((s) => s.dates[s.dates.length - 1]).sort();
  const desde = inicios[Math.floor(inicios.length * 0.75)];
  const hasta = finales[Math.floor(finales.length * 0.25)];
  if (!(desde < hasta)) return null;
  const dentro = series.filter((s) => s.dates[0] <= desde && s.dates[s.dates.length - 1] >= hasta);
  const habil = (f) => ![0, 6].includes(new Date(`${f.slice(0, 10)}T00:00:00Z`).getUTCDay());
  const dias = [...new Set(dentro.flatMap((s) => s.dates.filter((f) => f >= desde && f <= hasta && habil(f))))].sort();
  const matriz = dentro.map((s) => {
    const porDia = new Map(s.dates.map((f, i) => [f, s.strategy[i]]));
    return dias.map((f) => porDia.get(f) ?? 0);
  });
  return { desde, hasta, matriz };
}

/** Intervalo al 95% del Sharpe remuestreando bloques de un mes. Semilla fija:
 *  la misma serie da siempre el mismo intervalo. */
export function bootstrapSharpe(r, { repeticiones = 300, bloque = 21, semilla = 7 } = {}) {
  if (r.length < bloque * 6) return null;
  let estado = semilla >>> 0;
  const azar = () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const valores = [];
  for (let k = 0; k < repeticiones; k++) {
    let s = 0, s2 = 0, n = 0;
    while (n < r.length) {
      let i = Math.floor(azar() * r.length);
      for (let b = 0; b < bloque && n < r.length; b++, n++, i++) {
        const v = r[i % r.length];
        s += v; s2 += v * v;
      }
    }
    const sh = sharpeDe(s, s2, n);
    if (sh !== null) valores.push(sh);
  }
  if (valores.length < repeticiones / 2) return null;
  valores.sort((a, b) => a - b);
  const en = (q) => valores[Math.min(valores.length - 1, Math.floor(q * valores.length))];
  return { bajo: en(0.025), alto: en(0.975) };
}

/** Sharpe de la estrategia en los meses tranquilos y en los agitados del
 *  mercado (mitades según la volatilidad mensual del benchmark), y fracción de
 *  años con resultado positivo. */
export function estabilidad(dates, strategy, benchmark) {
  const meses = new Map();
  for (let i = 0; i < dates.length; i++) {
    const mes = dates[i].slice(0, 7);
    if (!meses.has(mes)) meses.set(mes, { e: [], m: [] });
    meses.get(mes).e.push(strategy[i]);
    meses.get(mes).m.push(benchmark[i]);
  }
  const lista = [...meses.values()].filter((x) => x.m.length >= 10);
  if (lista.length < 24) return null;
  const vol = (x) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
  const orden = [...lista].sort((a, b) => vol(a.m) - vol(b.m));
  const mitad = Math.floor(orden.length / 2);
  const anios = new Map();
  for (let i = 0; i < dates.length; i++) {
    const a = dates[i].slice(0, 4);
    anios.set(a, (anios.get(a) ?? 1) * (1 + strategy[i]));
  }
  return {
    calma: sharpeAnual(orden.slice(0, mitad).flatMap((x) => x.e)),
    agitado: sharpeAnual(orden.slice(mitad).flatMap((x) => x.e)),
    aniosPositivos: [...anios.values()].filter((v) => v > 1).length,
    anios: anios.size,
  };
}
