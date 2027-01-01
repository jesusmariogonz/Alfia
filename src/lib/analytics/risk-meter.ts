/* ============================================================
   Medidor de riesgo y volatilidad de mercado — portado de Pulso de
   Mercado (jgonzalez.app/lib/risk/riskMeter.js).
   ------------------------------------------------------------
   Indicador propio de 0 a 100 que sintetiza seis dimensiones del riesgo
   de mercado a partir de precios públicos diarios (Yahoo Finance).
   EXPERIMENTAL: describe el entorno de hoy; NO se ha validado que
   prediga nada, y no es una recomendación.

   Cada componente se normaliza contra su propia historia (percentil
   sobre los últimos 5 años), salvo el drawdown, que usa una tabla fija.
   El historial no se guarda: se recalcula de forma determinista a
   partir de los precios cada vez.
   ============================================================ */

const YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/";

export const SIMBOLOS = {
  vix: "^VIX",
  vix3m: "^VIX3M",
  vvix: "^VVIX",
  spy: "SPY",
  qqq: "QQQ",
  vt: "VT",
  vwo: "VWO",
  vnq: "VNQ",
  tlt: "TLT",
  gld: "GLD",
  hyg: "HYG",
  lqd: "LQD",
} as const;

const CANASTA_CORRELACION = ["spy", "qqq", "vt", "vwo", "vnq", "tlt", "gld"];

export const PESOS: Record<string, number> = {
  implicita: 0.25,
  realizada: 0.2,
  drawdown: 0.15,
  correlacion: 0.15,
  cola: 0.15,
  estres: 0.1,
};

const VENTANA_PERCENTIL = 1260;
const MIN_OBS_PERCENTIL = 500;
const RV_CORTA = 20;
const RV_LARGA = 252;
const VENTANA_CORR = 60;
const VENTANA_COLA = 120;
const TABLA_DRAWDOWN: [number, number][] = [
  [0, 0],
  [-0.02, 25],
  [-0.05, 50],
  [-0.1, 75],
  [-0.2, 100],
];

export const NIVELES = [
  { max: 20, nombre: "Muy bajo", color: "#16a34a" },
  { max: 40, nombre: "Bajo", color: "#84cc16" },
  { max: 60, nombre: "Moderado", color: "#eab308" },
  { max: 80, nombre: "Alto", color: "#f97316" },
  { max: 100, nombre: "Extremo", color: "#dc2626" },
];

export function nivelDe(score: number): number {
  const i = NIVELES.findIndex((n) => score <= n.max);
  return i === -1 ? NIVELES.length - 1 : i;
}

function cierreOficialMasReciente(r: {
  meta?: {
    regularMarketPrice?: number;
    regularMarketTime?: number;
    gmtoffset?: number;
    currentTradingPeriod?: { regular?: { end?: number } };
  };
}): { fecha: string; precio: number } | null {
  const meta = r.meta;
  const fin = meta?.currentTradingPeriod?.regular?.end;
  if (meta?.regularMarketPrice == null || meta?.regularMarketTime == null || fin == null) return null;
  if (meta.regularMarketTime < fin) return null;
  const off = meta.gmtoffset ?? 0;
  const fecha = new Date((meta.regularMarketTime + off) * 1000).toISOString().slice(0, 10);
  return { fecha, precio: meta.regularMarketPrice };
}

export async function descargar(simbolo: string): Promise<Map<string, number>> {
  const url = `${YAHOO}${encodeURIComponent(simbolo)}?range=10y&interval=1d&includeAdjustedClose=true`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Yahoo ${simbolo}: ${res.status}`);
  const json = await res.json();
  const r = json?.chart?.result?.[0];
  if (!r?.timestamp) throw new Error(`Yahoo ${simbolo}: sin datos`);
  const off = r.meta?.gmtoffset ?? 0;
  const cierre = r.indicators?.quote?.[0]?.close || [];
  const ajust = r.indicators?.adjclose?.[0]?.adjclose || null;
  const oficial = cierreOficialMasReciente(r);
  const serie = new Map<string, number>();
  const ultimo = r.timestamp.length - 1;
  r.timestamp.forEach((ts: number, i: number) => {
    const fecha = new Date((ts + off) * 1000).toISOString().slice(0, 10);
    let v = ajust && ajust[i] != null ? ajust[i] : cierre[i];
    if ((v == null || !Number.isFinite(v)) && i === ultimo && oficial?.fecha === fecha) {
      v = oficial.precio;
    }
    if (v == null || !Number.isFinite(v)) return;
    serie.set(fecha, v);
  });
  return serie;
}

function media(a: number[]): number {
  let s = 0;
  for (const x of a) s += x;
  return s / a.length;
}
function desv(a: number[]): number {
  const m = media(a);
  let s = 0;
  for (const x of a) s += (x - m) * (x - m);
  return Math.sqrt(s / (a.length - 1));
}
function corr(a: number[], b: number[]): number {
  const ma = media(a);
  const mb = media(b);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - ma;
    const db = b[i] - mb;
    sab += da * db;
    saa += da * da;
    sbb += db * db;
  }
  const d = Math.sqrt(saa * sbb);
  return d === 0 ? 0 : sab / d;
}

function percentilEn(valores: (number | null)[], i: number): number | null {
  const x = valores[i];
  if (x == null || !Number.isFinite(x)) return null;
  let n = 0;
  let menorIgual = 0;
  for (let j = Math.max(0, i - VENTANA_PERCENTIL + 1); j <= i; j++) {
    const v = valores[j];
    if (v == null || !Number.isFinite(v)) continue;
    n++;
    if (v <= x) menorIgual++;
  }
  if (n < MIN_OBS_PERCENTIL) return null;
  return (menorIgual / n) * 100;
}

function interpolar(tabla: [number, number][], x: number): number {
  if (x >= tabla[0][0]) return tabla[0][1];
  for (let k = 1; k < tabla.length; k++) {
    const [x1, y1] = tabla[k - 1];
    const [x0, y0] = tabla[k];
    if (x >= x0) return y1 + ((y0 - y1) * (x - x1)) / (x0 - x1);
  }
  return tabla[tabla.length - 1][1];
}

function alinear(series: Record<string, Map<string, number>>, fechas: string[]): Record<string, (number | null)[]> {
  const out: Record<string, (number | null)[]> = {};
  for (const [k, mapa] of Object.entries(series)) {
    const arr: (number | null)[] = new Array(fechas.length).fill(null);
    let ultimo: number | null = null;
    let hueco = 0;
    fechas.forEach((f, i) => {
      if (mapa.has(f)) {
        ultimo = mapa.get(f)!;
        hueco = 0;
        arr[i] = ultimo;
      } else if (ultimo != null && hueco < 3) {
        hueco++;
        arr[i] = ultimo;
      }
    });
    out[k] = arr;
  }
  return out;
}

export function calcularSerie(series: Record<string, Map<string, number>>) {
  const fechas = [...series.spy.keys()].sort();
  const A = alinear(series, fechas);
  const N = fechas.length;
  const disponible = (k: string) => A[k] && A[k].some((v) => v != null);

  const ret: Record<string, (number | null)[]> = {};
  for (const k of ["spy", ...CANASTA_CORRELACION, "hyg", "lqd"]) {
    if (!A[k]) continue;
    ret[k] = A[k].map((v, i) => (i > 0 && v != null && A[k][i - 1] != null ? Math.log(v / (A[k][i - 1] as number)) : null));
  }

  const implicita = disponible("vix") ? A.vix : null;

  let realizada: (number | null)[] | null = null;
  if (ret.spy) {
    realizada = new Array(N).fill(null);
    for (let i = RV_LARGA; i < N; i++) {
      const w20 = ret.spy.slice(i - RV_CORTA + 1, i + 1);
      const w252 = ret.spy.slice(i - RV_LARGA + 1, i + 1);
      if (w20.some((v) => v == null) || w252.some((v) => v == null)) continue;
      realizada[i] = desv(w20 as number[]) / desv(w252 as number[]);
    }
  }

  const drawdownScore: (number | null)[] = new Array(N).fill(null);
  const ddSpy: (number | null)[] = new Array(N).fill(null);
  const ddQqq: (number | null)[] = new Array(N).fill(null);
  for (const [k, destino] of [["spy", ddSpy], ["qqq", ddQqq]] as const) {
    if (!A[k]) continue;
    for (let i = 0; i < N; i++) {
      if (i < 100 || A[k][i] == null) continue;
      let pico = -Infinity;
      for (let j = Math.max(0, i - 251); j <= i; j++) {
        const v = A[k][j];
        if (v != null && v > pico) pico = v;
      }
      destino[i] = (A[k][i] as number) / pico - 1;
    }
  }
  for (let i = 0; i < N; i++) {
    const puntos = [ddSpy[i], ddQqq[i]].filter((v): v is number => v != null).map((v) => interpolar(TABLA_DRAWDOWN, v));
    if (puntos.length) drawdownScore[i] = media(puntos);
  }

  const canasta = CANASTA_CORRELACION.filter((k) => ret[k]);
  let correlacion: (number | null)[] | null = null;
  if (canasta.length >= 4) {
    correlacion = new Array(N).fill(null);
    for (let i = RV_LARGA; i < N; i++) {
      const ventanas = canasta.map((k) => ret[k].slice(i - VENTANA_CORR + 1, i + 1));
      if (ventanas.some((w) => w.some((v) => v == null))) continue;
      let s = 0;
      let n = 0;
      for (let a = 0; a < ventanas.length; a++) {
        for (let b = a + 1; b < ventanas.length; b++) {
          s += corr(ventanas[a] as number[], ventanas[b] as number[]);
          n++;
        }
      }
      correlacion[i] = s / n;
    }
  }

  let cola: (number | null)[] | null = null;
  if (ret.spy) {
    cola = new Array(N).fill(null);
    const k = Math.max(1, Math.ceil(0.05 * VENTANA_COLA));
    for (let i = VENTANA_COLA; i < N; i++) {
      const w = ret.spy.slice(i - VENTANA_COLA + 1, i + 1);
      if (w.some((v) => v == null)) continue;
      const peores = [...(w as number[])].sort((a, b) => a - b).slice(0, k);
      cola[i] = -media(peores);
    }
  }

  const subEstres: { clave: string; v: (number | null)[] }[] = [];
  if (disponible("vix") && disponible("vix3m")) {
    subEstres.push({
      clave: "vix_vix3m",
      v: A.vix.map((x, i) => (x != null && A.vix3m[i] != null ? x / (A.vix3m[i] as number) : null)),
    });
  }
  if (disponible("vvix")) subEstres.push({ clave: "vvix", v: A.vvix });
  if (A.hyg && A.lqd && disponible("hyg") && disponible("lqd")) {
    const rel = A.hyg.map((x, i) => (x != null && A.lqd[i] != null ? Math.log(x / (A.lqd[i] as number)) : null));
    subEstres.push({
      clave: "credito",
      v: rel.map((x, i) => (i >= 20 && x != null && rel[i - 20] != null ? -(x - (rel[i - 20] as number)) : null)),
    });
  }

  const pct = (arr: (number | null)[] | null, i: number) => (arr ? percentilEn(arr, i) : null);

  const filas: { fecha: string; score: number | null; componentes: Record<string, number | null> }[] = [];
  for (let i = 0; i < N; i++) {
    const c: Record<string, number | null> = {
      implicita: pct(implicita, i),
      realizada: pct(realizada, i),
      drawdown: drawdownScore[i],
      correlacion: pct(correlacion, i),
      cola: pct(cola, i),
      estres: null,
    };
    const subs = subEstres.map((s) => pct(s.v, i)).filter((v): v is number => v != null);
    if (subs.length) c.estres = media(subs);

    let suma = 0;
    let peso = 0;
    for (const [k, w] of Object.entries(PESOS)) {
      if (c[k] != null) {
        suma += (c[k] as number) * w;
        peso += w;
      }
    }
    const n = Object.values(c).filter((v) => v != null).length;
    const score = c.implicita != null && n >= 4 && peso > 0 ? suma / peso : null;
    filas.push({ fecha: fechas[i], score, componentes: c });
  }

  return { fechas, filas, detalle: { A, ddSpy, ddQqq, realizada, correlacion, cola, subEstres } };
}

export type RiskMeterResult =
  | {
      ok: true;
      fecha: string;
      score: number;
      nivel: string;
      nivelIndice: number;
      delta1d: number;
      componentes: Record<string, { score: number; peso: number; detalle: string } | null>;
      faltantes: string[];
      historial: { fecha: string; score: number }[];
      metodo: string;
      aviso: string;
      calculadoEn: string;
    }
  | { ok: false; error: string; faltantes?: string[] };

export async function calcularMedidor({ dias = 90, locale = "es" }: { dias?: number; locale?: "es" | "en" } = {}): Promise<RiskMeterResult> {
  const resultados = await Promise.all(
    Object.entries(SIMBOLOS).map(async ([k, s]) => {
      try {
        return [k, await descargar(s)] as const;
      } catch {
        return [k, null] as const;
      }
    }),
  );
  const series: Record<string, Map<string, number>> = {};
  const faltantes: string[] = [];
  for (const [k, serie] of resultados) {
    if (serie && serie.size > 300) series[k] = serie;
    else faltantes.push(k);
  }
  if (!series.spy || !series.vix) {
    return { ok: false, error: "No se pudieron obtener los precios base (SPY y VIX).", faltantes };
  }

  const { filas, detalle } = calcularSerie(series);

  const ahoraET = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  const hoyET = `${ahoraET.getFullYear()}-${String(ahoraET.getMonth() + 1).padStart(2, "0")}-${String(ahoraET.getDate()).padStart(2, "0")}`;
  const minutos = ahoraET.getHours() * 60 + ahoraET.getMinutes();
  let fin = filas.length - 1;
  if (filas[fin]?.fecha === hoyET && minutos < 16 * 60 + 20) fin -= 1;

  while (fin >= 0 && filas[fin].score == null) fin -= 1;
  if (fin < 1) return { ok: false, error: "Historia insuficiente para calcular el medidor.", faltantes };

  const hoy = filas[fin];
  const ayer = filas[fin - 1];
  const historial = filas
    .slice(Math.max(0, fin - dias + 1), fin + 1)
    .filter((f): f is { fecha: string; score: number; componentes: Record<string, number | null> } => f.score != null)
    .map((f) => ({ fecha: f.fecha, score: Math.round(f.score * 10) / 10 }));

  const { A, ddSpy, ddQqq, realizada, correlacion, cola } = detalle;
  const f2 = (x: number | null | undefined, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
  const en = locale === "en";
  const detalles: Record<string, string> = {
    implicita: `VIX ${f2(A.vix?.[fin])}`,
    realizada: `${en ? "SPY realized vol. 20d / 252d" : "Vol. realizada 20d / 252d de SPY"}: ${f2(realizada?.[fin], 2)}×`,
    drawdown: `${en ? "From 1-year high" : "Desde su máximo de 1 año"}: SPY ${f2((ddSpy[fin] ?? 0) * 100)}%, QQQ ${f2((ddQqq[fin] ?? 0) * 100)}%`,
    correlacion: `${en ? "Average correlation" : "Correlación promedio"} (60d): ${f2(correlacion?.[fin], 2)}`,
    cola: `CVaR 95% (120d): −${f2((cola?.[fin] ?? 0) * 100, 2)}% ${en ? "daily" : "diario"}`,
    estres: `VIX/VIX3M ${f2(A.vix3m ? (A.vix?.[fin] as number) / (A.vix3m[fin] as number) : null, 2)}${A.vvix ? ` · VVIX ${f2(A.vvix[fin])}` : ""}`,
  };

  const componentes: Record<string, { score: number; peso: number; detalle: string } | null> = {};
  for (const k of Object.keys(PESOS)) {
    const v = hoy.componentes[k];
    componentes[k] = v == null ? null : { score: Math.round(v), peso: PESOS[k], detalle: detalles[k] };
  }

  const score = Math.round(hoy.score as number);
  const delta = Math.round(hoy.score as number) - Math.round(ayer.score as number);
  return {
    ok: true,
    fecha: hoy.fecha,
    score,
    nivel: NIVELES[nivelDe(score)].nombre,
    nivelIndice: nivelDe(score),
    delta1d: delta,
    componentes,
    faltantes,
    historial,
    metodo:
      en
        ? "Each component is measured as a percentile against the last 5 years (drawdown uses a fixed table). Weights: implied volatility 25%, realized 20%, drawdown 15%, correlation 15%, tail 15%, stress 10%."
        : "Cada componente se mide como percentil contra los últimos 5 años (el drawdown usa una tabla fija). Pesos: volatilidad implícita 25%, realizada 20%, drawdown 15%, correlación 15%, cola 15%, estrés 10%.",
    aviso:
      en
        ? "Informational, EXPERIMENTAL indicator. It is not a prediction or a recommendation, and its predictive power has not been validated yet."
        : "Indicador informativo y EXPERIMENTAL. No es una predicción ni una recomendación, y todavía no se ha validado que tenga poder predictivo.",
    calculadoEn: new Date().toISOString(),
  };
}
