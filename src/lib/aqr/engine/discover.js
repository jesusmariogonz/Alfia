/* ============================================================
   DISCOVER — investigación real de fuentes públicas.
   ------------------------------------------------------------
   Seis fuentes. La 0 (interna) va siempre primero y sola. Las 4
   siguientes -- arXiv, OpenAlex, Semantic Scholar y Crossref -- se
   consultan EN PARALELO y se combinan (no es "la primera que tenga algo
   gana"; eso dejaba el 28-dic-2026, confirmado en producción, que casi
   todo saliera de arXiv porque rara vez se queda sin papers nuevos en un
   dominio, aunque las otras tres ya estuvieran conectadas desde antes).
   Los resultados de las 4 se deduplican (por URL y por título
   normalizado, porque el mismo paper puede estar indexado en más de un
   catálogo con URLs distintas) y se intercalan round-robin entre
   catálogos, para que ningún catálogo domine la mezcla. Solo si las 4
   juntas no tienen NADA nuevo se recurre a la 5, búsqueda web de Claude
   (la única que cuesta tokens de LLM).
   0. Experimentos internos de jgonzalez.app (gratuita, cero red --
      lee la bitácora real de decisiones del motor de trading
      algorítmico, lib/trading/decisiones.js). Va primero: es evidencia
      propia ya pagada (con capital real o paper) sobre qué funcionó y
      qué no en este mismo universo de mercado, así que formalizarla con
      el rigor de AQR (walk-forward, placebo, DSR) suma más que un paper
      genérico la primera vez que se consulta.
   1. arXiv (gratuita, sin autenticación, solo q-fin —
      https://info.arxiv.org/help/api/index.html).
   2. OpenAlex (gratuita, sin autenticación, catálogo académico abierto
      mucho más amplio que arXiv -- incluye SSRN, NBER, papers de bancos
      centrales y journals de finanzas indexados — https://openalex.org/).
   3. Semantic Scholar (gratuita, sin autenticación -- catálogo
      independiente de OpenAlex, con su propio ranking de relevancia e
      indexación de preprints/actas de conferencia que a veces OpenAlex
      no cubre todavía — https://api.semanticscholar.org/).
   4. Crossref (gratuita, sin autenticación -- el registro oficial de
      DOIs de la mayoría de journals y de muchos working papers, agregado
      2026-12-28 a pedido del usuario — https://api.crossref.org/). En la
      práctica cubre buena parte de SSRN y NBER de rebote: ambos registran
      DOI en Crossref para sus papers (confirmado en vivo: una búsqueda de
      "momentum anomaly factor" trajo un DOI con prefijo 10.2139/ssrn.*).
      Se probó agregar también NBER directo (RSS) y DOAJ, pero NBER
      bloquea con 403 cualquier request automatizado desde este tipo de
      red, y DOAJ respondió con error de servidor en las pruebas -- ninguna
      de las dos es confiable para producción sin más trabajo, así que se
      quedan fuera por ahora (Crossref ya cubre buena parte de lo que NBER
      aportaría, vía los DOI).
   5. Búsqueda web de Claude (cuesta LLM) — solo si las 4 de arriba, juntas,
      no tienen nada nuevo. A pedido del usuario (2026-12-29), una de sus
      búsquedas va acotada a "site:academia.edu": se pidió agregar
      academia.edu como fuente directa, pero su propio robots.txt
      bloquea bots genéricos (solo exceptúa a GPTBot) y, probado en vivo,
      responde 403 con el reto anti-bot de Cloudflare ("Just a moment...")
      a cualquier request automatizado -- mismo problema ya documentado
      arriba con NBER/DOAJ. La búsqueda web es la única vía viable, y como
      academia.edu es autopublicación sin arbitraje, el prompt exige más
      escepticismo con sus resultados que con cualquier otra fuente.
   En las fuentes públicas se indexa solo metadata (título, resumen,
   enlace) — nunca se reproduce el PDF/texto completo. La fuente interna
   es contenido propio del mismo sitio, así que no aplica esa restricción.

   Dominios alineados con los ya usados en /pulso-mercado/research
   (lib/research/registro.js TEMAS) para que el conocimiento de AQR y el
   del Research Lab manual hablen el mismo lenguaje.
   ============================================================ */

import { registrarFuente } from "@/lib/aqr/db";
import { elegirModelo } from "@/lib/llm/router";
import { llamarClaude } from "@/lib/llm/cliente";
import { DECISIONES } from "@/lib/trading/decisiones";

const ARXIV_API = "https://export.arxiv.org/api/query";
const OPENALEX_API = "https://api.openalex.org/works";
const SEMANTIC_SCHOLAR_API = "https://api.semanticscholar.org/graph/v1/paper/search";
const CROSSREF_API = "https://api.crossref.org/works";

export const DOMINIOS = [
  { id: "volatility-research", query: 'cat:q-fin.ST AND abs:volatility', openAlexQuery: "stock market volatility forecasting" },
  { id: "return-predictability", query: 'cat:q-fin.ST AND abs:momentum', openAlexQuery: "stock momentum return predictability" },
  { id: "mean-reversion", query: 'cat:q-fin.ST AND abs:"mean reversion"', openAlexQuery: "mean reversion stock returns" },
  { id: "market-regimes", query: 'cat:q-fin.ST AND abs:regime', openAlexQuery: "market regime detection" },
  { id: "market-anomalies", query: 'cat:q-fin.ST AND abs:anomaly', openAlexQuery: "stock market anomaly" },
  { id: "factor-research", query: 'cat:q-fin.PM AND abs:factor', openAlexQuery: "equity factor investing" },
  { id: "financial-ml", query: 'cat:q-fin.ST AND abs:"machine learning"', openAlexQuery: "machine learning stock market prediction" },
  { id: "portfolio-construction", query: 'cat:q-fin.PM AND abs:portfolio', openAlexQuery: "portfolio construction optimization" },
  { id: "liquidity-microstructure", query: 'cat:q-fin.TR AND abs:liquidity', openAlexQuery: "market microstructure liquidity" },
  { id: "seasonality-calendar", query: 'cat:q-fin.ST AND abs:seasonality', openAlexQuery: "stock market seasonality calendar effects" },
  { id: "cross-asset-momentum", query: 'cat:q-fin.PM AND abs:"cross-asset"', openAlexQuery: "cross asset momentum trend following" },
  { id: "etf-flows", query: 'cat:q-fin.TR AND abs:"fund flows"', openAlexQuery: "ETF fund flows predictability" },
  { id: "sentiment-text", query: 'cat:q-fin.ST AND abs:sentiment', openAlexQuery: "investor sentiment stock returns" },
  // Agregado 2026-12-28 a pedido del usuario, para investigar reglas de
  // stop-loss/control de riesgo con evidencia real antes de diseñar la
  // capa de salvaguarda universal en paperTrading.js -- q-fin.RM es la
  // categoría de arXiv de Risk Management. Ajustado el mismo día: la
  // query original (solo cat:q-fin.RM AND abs:"stop loss") traía puros
  // papers de seguros/actuaría (reaseguro, pricing de seguros climáticos),
  // porque q-fin.RM cubre explícitamente riesgo de seguros y "stop-loss"
  // ahí también es un término de contratos de reaseguro, no de trading --
  // se confirmó corriendo el ciclo real (sessionId 107, 2026-12-28): los
  // 5 papers encontrados fueron todos de ese tipo y HYPOTHESIZE los
  // descartó. Ahora exige contexto de trading/portafolio (trading,
  // portfolio o drawdown en el abstract) y excluye "insurance", y suma
  // q-fin.TR/q-fin.PM como categorías alternativas por si el paper
  // relevante está catalogado ahí en vez de en q-fin.RM.
  {
    id: "stop-loss-risk-management",
    query: '(cat:q-fin.RM OR cat:q-fin.TR OR cat:q-fin.PM) AND abs:"stop loss" AND (abs:trading OR abs:portfolio OR abs:drawdown) ANDNOT abs:insurance',
    openAlexQuery: "stop loss trading strategy portfolio drawdown risk management",
  },
  // Agregado 2026-12-28 a pedido del usuario: literatura de trading
  // algorítmico en general (diseño de estrategia, ejecución, backtesting
  // sistemático) -- distinto de financial-ml (predicción vía ML) y de
  // stop-loss-risk-management (control de riesgo específico), que ya
  // cubrían piezas puntuales pero no el tema completo. q-fin.TR es la
  // categoría de arXiv de Trading and Market Microstructure.
  { id: "algorithmic-trading", query: 'cat:q-fin.TR AND abs:"algorithmic trading"', openAlexQuery: "algorithmic trading strategy backtesting" },
  // Agregado 2026-12-28 a pedido del usuario: commodities/materias
  // primas como dominio propio de investigación -- el universo
  // investable de AQR ya incluye commodities (habilitado antes), pero
  // DISCOVER no tenía ningún dominio que buscara literatura específica
  // sobre ellas. Sin categoría arXiv dedicada a commodities, así que se
  // busca en las tres categorías q-fin donde suele aparecer esta
  // literatura (ST, TR, PR). Probado en vivo contra la API real de
  // arXiv: trae papers directamente aplicables (forecasting de futuros
  // de commodities, roll de contratos, estacionalidad).
  {
    id: "commodities",
    query: "(cat:q-fin.ST OR cat:q-fin.TR OR cat:q-fin.PR) AND (abs:commodity OR abs:commodities)",
    openAlexQuery: "commodity futures price forecasting trading strategy",
  },
  // Agregado 2027-01-01 a pedido del usuario: prediction markets
  // (Polymarket y similares) como dominio propio -- motivado por una
  // publicación real sobre patrones de wallets/insiders en Polymarket
  // (1.3B trades, 2.7M wallets indexados por un tercero). Sin categoría
  // arXiv dedicada: "prediction market" aparece disperso en
  // cs.GT/cs.CE/cs.AI/q-fin.TR/econ.GN, así que se deja sin cat: y se
  // acota con los términos que sí importan para esto (eficiencia,
  // arbitraje, informed trading) en vez de con una categoría, para no
  // traer ruido de teoría de juegos pura. Probado en vivo el mismo día
  // contra arXiv y OpenAlex: 10/10 y 8/8 resultados directamente
  // relevantes (arbitraje, informed trading, AMM vs CLOB, agentes LLM de
  // trading en prediction markets), nada del ruido de "insurance" que sí
  // salió con stop-loss-risk-management antes de acotarlo.
  {
    id: "prediction-markets",
    query: 'abs:"prediction market" AND (abs:efficiency OR abs:arbitrage OR abs:insider OR abs:informed)',
    openAlexQuery: "prediction market efficiency arbitrage informed trading",
  },
];

/* Palabras clave en español que identifican cada dominio dentro del
   texto libre que DECIDE escribe (siguiente_paso/razon) -- no es una
   traducción exacta de cada id, es cómo DECIDE realmente nombra estos
   temas en sus recomendaciones (ver ejemplo real del 2026-12-30:
   "regímenes de mercado o microestructura de volumen"). Permite que la
   recomendación de DECIDE sesgue la elección de dominio de DISCOVER sin
   necesitar otra llamada a LLM -- un match determinista de palabras,
   auditable y que nunca inventa un dominio que no exista en DOMINIOS. */
const DOMINIO_KEYWORDS = {
  "volatility-research": ["volatilidad", "volatility"],
  "return-predictability": ["momentum", "predictibilidad de retorno", "return predictability"],
  "mean-reversion": ["reversión a la media", "mean reversion"],
  "market-regimes": ["régimen de mercado", "regimen de mercado", "regímenes de mercado", "market regime"],
  "market-anomalies": ["anomalía", "anomalias", "anomaly"],
  "factor-research": ["factor investing", "inversión por factores", "factor research"],
  "financial-ml": ["machine learning", "aprendizaje automático"],
  "portfolio-construction": ["construcción de portafolio", "portfolio construction"],
  "liquidity-microstructure": ["microestructura", "liquidez", "volumen", "microstructure"],
  "seasonality-calendar": ["estacionalidad", "efecto calendario", "seasonality"],
  "cross-asset-momentum": ["cross-asset", "cross asset"],
  "etf-flows": ["flujos de etf", "fund flows", "etf flows"],
  "sentiment-text": ["sentimiento de inversionista", "investor sentiment"],
  "stop-loss-risk-management": ["stop-loss", "stop loss", "gestión de riesgo", "risk management"],
  "algorithmic-trading": ["trading algorítmico", "algorithmic trading"],
  "commodities": ["commodities", "materias primas"],
  "prediction-markets": ["prediction market", "mercado de predicción", "mercados de predicción", "polymarket"],
};
const NEGACIONES_DECIDE = ["avoid", "pause", "saturat", "deprioriti", "stop pursuing", "away from", "evitar", "pausar", "saturad", "sin priorizar", "no priorizar", "dejar de", "alejar"];

/** Busca si el texto de la última decisión de DECIDE (siguiente_paso +
 *  razon) nombra alguno de los dominios conocidos -- y si lo nombra
 *  para perseguirlo o para evitarlo (negación a 30 caracteres antes de
 *  la palabra clave encontrada). Devuelve el PRIMER dominio sugerido
 *  (no niega ambigüedad) y la lista completa de dominios a evitar. */
function sugerenciaDominioDesdeDecision(ultimaDecision) {
  if (!ultimaDecision?.siguiente_paso && !ultimaDecision?.razon) return { sugerido: null, evitar: [] };
  const texto = `${ultimaDecision.siguiente_paso || ""} ${ultimaDecision.razon || ""}`.toLowerCase();
  let sugerido = null;
  const evitar = [];
  for (const [id, keywords] of Object.entries(DOMINIO_KEYWORDS)) {
    for (const kw of keywords) {
      const idx = texto.indexOf(kw);
      if (idx === -1) continue;
      const contextoPrevio = texto.slice(Math.max(0, idx - 30), idx);
      if (NEGACIONES_DECIDE.some((n) => contextoPrevio.includes(n))) {
        evitar.push(id);
      } else if (!sugerido) {
        sugerido = id;
      }
    }
  }
  return { sugerido, evitar };
}

/** Elige el dominio del ciclo: forzado explícitamente (máxima
 *  prioridad) > el `dominio` que DECIDE indicó > el que su texto nombre
 *  (decisiones anteriores a ese campo) > aleatorio, excluyendo los que DECIDE
 *  pidió evitar explícitamente (saturados/pausados) si eso deja al
 *  menos un candidato. Devuelve también `origenSeleccion`, texto legible
 *  para el log de la etapa -- nunca se sesga en silencio. */
function elegirDominio(dominioForzado, ultimaDecision = null) {
  if (dominioForzado) {
    const match = DOMINIOS.find((d) => d.id === dominioForzado);
    if (match) return { dominio: match, explicito: true, origenSeleccion: `forzado explícitamente (${dominioForzado})` };
  }

  const indicado = DOMINIOS.find((d) => d.id === ultimaDecision?.dominio);
  if (indicado) {
    return { dominio: indicado, explicito: true, origenSeleccion: `indicado por DECIDE ("${ultimaDecision.siguiente_paso}")` };
  }

  const { sugerido, evitar } = sugerenciaDominioDesdeDecision(ultimaDecision);
  if (sugerido) {
    const match = DOMINIOS.find((d) => d.id === sugerido);
    if (match) {
      return {
        dominio: match,
        origenSeleccion: `sugerido por la última decisión de DECIDE ("${ultimaDecision.siguiente_paso}")`,
      };
    }
  }

  const candidatos = evitar.length > 0 ? DOMINIOS.filter((d) => !evitar.includes(d.id)) : DOMINIOS;
  const pool = candidatos.length > 0 ? candidatos : DOMINIOS;
  const elegido = pool[Math.floor(Math.random() * pool.length)];
  return {
    dominio: elegido,
    origenSeleccion: evitar.length > 0
      ? `aleatorio entre los no excluidos (DECIDE pidió evitar: ${evitar.join(", ")})`
      : "aleatorio (sin sugerencia reconocible de DECIDE)",
  };
}

function decodeXmlEntities(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extraer(tag, bloque) {
  const m = bloque.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return m ? decodeXmlEntities(m[1]) : null;
}

/** Año y autores tal como los da el catálogo, al final del resumen. */
function conDatosDePublicacion(p) {
  const anio = String(p.anio || p.publicado || "").slice(0, 4);
  const autores = (p.autores || []).filter(Boolean).slice(0, 3).join(", ");
  const datos = [/^\d{4}$/.test(anio) ? `Year: ${anio}` : null, autores ? `Authors: ${autores}` : null].filter(Boolean).join(". ");
  return datos ? `${p.resumen || ""}\n[${datos}]` : p.resumen;
}

/** Parser mínimo del Atom feed de arXiv — no se agrega una dependencia
 *  XML completa solo para extraer título/id/resumen de un formato fijo. */
function parsearFeedArxiv(xml) {
  const entradas = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  return entradas.map((e) => ({
    titulo: extraer("title", e),
    url: (extraer("id", e) || "").replace(/^http:/, "https:"),
    resumen: extraer("summary", e),
    publicado: extraer("published", e),
    autores: [...e.matchAll(/<name>([^<]+)<\/name>/g)].map((x) => x[1].trim()),
    _fuente: "arxiv",
  })).filter((p) => p.titulo && p.url);
}

/** Primera fuente externa: arXiv, solo q-fin. Antes vivía inline dentro
 *  de descubrirFuentes(); se separó para poder correrla en paralelo con
 *  OpenAlex/Semantic Scholar/Crossref en vez de como fallback secuencial
 *  (ver nota al inicio del archivo, 28-dic-2026). */
async function buscarFuentesArxiv({ dominio, maxResultados, existentes, busquedaEspecifica }) {
  // Cuando DECIDE dio una frase de búsqueda específica (ver decide.js),
  // se suma como término AND al query estructurado del dominio -- nunca
  // lo reemplaza, porque arXiv exige al menos una categoría (cat:) y el
  // query genérico ya trae la correcta para este dominio.
  const query = busquedaEspecifica
    ? `${dominio.query} AND abs:"${busquedaEspecifica.replace(/"/g, "")}"`
    : dominio.query;
  const params = new URLSearchParams({
    search_query: query,
    sortBy: "submittedDate",
    sortOrder: "descending",
    start: "0",
    max_results: String(maxResultados * 3),
  });
  try {
    const res = await fetch(`${ARXIV_API}?${params.toString()}`, {
      headers: { "User-Agent": "AQR-research (investigación cuantitativa, uso de la API pública de arXiv)" },
    });
    if (!res.ok) throw new Error(`arXiv API respondió ${res.status}`);
    const xml = await res.text();
    const papers = parsearFeedArxiv(xml).filter((p) => !existentes.has(p.url)).slice(0, maxResultados);
    return { papers, error: null };
  } catch (err) {
    return { papers: [], error: err.message || String(err) };
  }
}

/** OpenAlex no da el resumen en texto plano (por licencias de los
 *  editores originales) -- lo da como "índice invertido" (palabra ->
 *  posiciones donde aparece). Se reconstruye la oración reordenando por
 *  posición; es exactamente el dato que publica OpenAlex bajo CC0 para
 *  este uso, no una forma de evadir ningún límite de licencia. */
function reconstruirResumenOpenAlex(indiceInvertido) {
  if (!indiceInvertido || typeof indiceInvertido !== "object") return null;
  const posiciones = [];
  for (const [palabra, idxs] of Object.entries(indiceInvertido)) {
    for (const i of idxs) posiciones[i] = palabra;
  }
  const texto = posiciones.filter(Boolean).join(" ").trim();
  return texto || null;
}

/* IDs de ADR (lib/trading/decisiones.js) con un hallazgo cuantitativo
   real y formalizable como hipótesis (señal, universo, filtro o regla
   de riesgo con evidencia a favor o en contra) -- se excluyen a propósito
   los que son puro bugfix/infra (ej. 0021 bug de fechas de yfinance, 0031
   TIF de IBKR, 0035 reconciliación) porque no son una hipótesis de mercado
   que AQR pueda re-probar, solo deuda técnica ya resuelta en ese otro
   sistema. Cada uno es una pista de qué podría funcionar (o ya se sabe
   que no) en el mismo universo de mercado, para que AQR la formalice y
   la someta a su propio rigor (walk-forward + placebo + DSR), que es más
   estricto que el que tenía el sistema original cuando se tomó la decisión. */
const ADR_IDS_RELEVANTES = [
  "0004", "0006", "0007", "0010", "0013", "0016", "0018",
  "0019", "0025", "0026", "0027", "0033", "0034",
];

/** Fuente 0, antes que cualquier búsqueda externa: la bitácora de
 *  decisiones real del motor de trading algorítmico de jgonzalez.app
 *  (ADR = Architecture Decision Record, con cifras documentadas, nunca
 *  inventadas -- ver lib/trading/decisiones.js). No es una búsqueda en
 *  red: es contenido propio ya cargado en el bundle, así que no puede
 *  fallar por red y no cuesta nada. Se autolimita sola: una vez que las
 *  ~13 entradas relevantes ya están registradas como fuente (sus URLs
 *  están en `existentes`), esta función no devuelve nada más y el ciclo
 *  cae naturalmente a arXiv como si no existiera. */
function buscarFuentesInternas({ maxResultados, existentes }) {
  const candidatas = ADR_IDS_RELEVANTES
    .map((id) => DECISIONES.find((d) => d.id === id))
    .filter(Boolean)
    .map((d) => ({
      titulo: `ADR ${d.id} (jgonzalez.app) — ${d.titulo}`,
      url: `https://jgonzalez.app/pulso-mercado/trading/bitacora#adr-${d.id}`,
      resumen: `Estado: ${d.estado}. ${d.resumen}`,
      _fuente: "interno_jgonzalez",
    }))
    .filter((f) => !existentes.has(f.url))
    .slice(0, maxResultados);
  return { papers: candidatas, error: null };
}

/** Segunda fuente, antes de pagar por búsqueda web: catálogo académico
 *  abierto (gratuito, sin autenticación) con cobertura mucho más amplia
 *  que arXiv -- SSRN, NBER, bancos centrales, journals de finanzas. */
async function buscarFuentesOpenAlex({ dominio, maxResultados, existentes, busquedaEspecifica }) {
  // OJO: NUNCA pongas sort=publication_date:desc junto con `search` -- OpenAlex
  // solo clasifica por relevancia (coincidencia real con la búsqueda) cuando no
  // se pide ningún `sort` explícito; pedir orden por fecha DESCARTA por completo
  // ese ranking y devuelve los papers más recientes que compartan cualquier
  // palabra suelta con la búsqueda, sin importar si tratan del tema. Confirmado
  // en vivo: "stock market anomaly" con sort de fecha trajo papers de pronóstico
  // de inventarios y de la Ley de Okun; sin sort trajo puros papers de verdad
  // sobre anomalías bursátiles. Para seguir priorizando investigación reciente
  // sin perder relevancia, se filtra por fecha en vez de ordenar por fecha.
  const haceTresAnios = new Date();
  haceTresAnios.setFullYear(haceTresAnios.getFullYear() - 3);
  const fechaMinima = haceTresAnios.toISOString().slice(0, 10);

  const params = new URLSearchParams({
    search: busquedaEspecifica || dominio.openAlexQuery || dominio.id,
    per_page: String(maxResultados * 3),
    filter: `has_abstract:true,from_publication_date:${fechaMinima}`,
  });
  try {
    const res = await fetch(`${OPENALEX_API}?${params.toString()}`, {
      headers: { "User-Agent": "AQR-research (investigación cuantitativa, uso de la API pública de OpenAlex)" },
    });
    if (!res.ok) throw new Error(`OpenAlex API respondió ${res.status}`);
    const data = await res.json();
    const papers = (data.results || [])
      .map((w) => ({
        titulo: w.title || w.display_name || null,
        url: w.primary_location?.landing_page_url || (w.doi ? `https://doi.org/${w.doi.replace(/^https?:\/\/doi\.org\//, "")}` : w.id) || null,
        resumen: reconstruirResumenOpenAlex(w.abstract_inverted_index),
        anio: w.publication_year,
        autores: (w.authorships || []).map((a) => a.author?.display_name),
        _fuente: "openalex",
      }))
      .filter((p) => p.titulo && p.url && p.resumen && !existentes.has(p.url))
      .slice(0, maxResultados);
    return { papers, error: null };
  } catch (err) {
    return { papers: [], error: err.message || String(err) };
  }
}

/** Tercera fuente, antes de pagar por búsqueda web: Semantic Scholar,
 *  otro catálogo académico abierto gratuito, con su propio índice
 *  (distinto del de OpenAlex -- no es un espejo) que a veces encuentra
 *  preprints o actas de conferencia recientes que OpenAlex todavía no
 *  indexó. Filtra por año como OpenAlex (no hay forma de pedir "últimos
 *  N días" en su API de búsqueda), y descarta resultados sin resumen. */
async function buscarFuentesSemanticScholar({ dominio, maxResultados, existentes, busquedaEspecifica }) {
  const haceTresAnios = new Date().getFullYear() - 3;
  const params = new URLSearchParams({
    query: busquedaEspecifica || dominio.openAlexQuery || dominio.id,
    year: `${haceTresAnios}-`,
    fields: "title,abstract,externalIds,openAccessPdf,url",
    limit: String(maxResultados * 3),
  });
  try {
    const res = await fetch(`${SEMANTIC_SCHOLAR_API}?${params.toString()}`, {
      headers: { "User-Agent": "AQR-research (investigación cuantitativa, uso de la API pública de Semantic Scholar)" },
    });
    if (!res.ok) throw new Error(`Semantic Scholar API respondió ${res.status}`);
    const data = await res.json();
    const papers = (data.data || [])
      .map((w) => ({
        titulo: w.title || null,
        // DOI primero (enlace estable y citable) -- si no hay, la propia
        // página de Semantic Scholar del paper, que siempre existe.
        url: (w.externalIds?.DOI ? `https://doi.org/${w.externalIds.DOI}` : null) || w.url || null,
        resumen: w.abstract || null,
        anio: w.year,
        autores: (w.authors || []).map((a) => a.name),
        _fuente: "semantic_scholar",
      }))
      .filter((p) => p.titulo && p.url && p.resumen && !existentes.has(p.url))
      .slice(0, maxResultados);
    return { papers, error: null };
  } catch (err) {
    return { papers: [], error: err.message || String(err) };
  }
}

/** Crossref da el resumen como abstract en formato JATS (XML de
 *  publicaciones académicas, ej. "<jats:p>texto</jats:p>") -- se quitan
 *  las etiquetas para dejar texto plano, igual que arXiv/OpenAlex ya
 *  devuelven texto plano por su cuenta. */
function limpiarResumenCrossref(abstract) {
  if (!abstract) return null;
  const texto = abstract.replace(/<\/?jats:[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return texto || null;
}

/** Cuarta fuente externa, agregada 2026-12-28 a pedido del usuario:
 *  Crossref, el registro oficial de DOIs de la mayoría de journals (y de
 *  muchos working papers de SSRN/NBER, que registran su propio DOI ahí --
 *  ver nota al inicio del archivo). Gratuita, sin autenticación; se pide
 *  con buena etiqueta (identificando el sitio, no un correo personal, en
 *  el User-Agent) para entrar al "polite pool" de Crossref y tener mejor
 *  límite de velocidad. */
async function buscarFuentesCrossref({ dominio, maxResultados, existentes, busquedaEspecifica }) {
  const haceTresAnios = new Date();
  haceTresAnios.setFullYear(haceTresAnios.getFullYear() - 3);
  const fechaMinima = haceTresAnios.toISOString().slice(0, 10);
  const params = new URLSearchParams({
    query: busquedaEspecifica || dominio.openAlexQuery || dominio.id,
    filter: `from-pub-date:${fechaMinima},has-abstract:true`,
    rows: String(maxResultados * 3),
    select: "title,abstract,DOI,published,author",
  });
  try {
    const res = await fetch(`${CROSSREF_API}?${params.toString()}`, {
      headers: { "User-Agent": "AQR-research (investigación cuantitativa, uso de la API pública de Crossref)" },
    });
    if (!res.ok) throw new Error(`Crossref API respondió ${res.status}`);
    const data = await res.json();
    const papers = (data.message?.items || [])
      .map((w) => ({
        titulo: Array.isArray(w.title) ? w.title[0] : (w.title || null),
        url: w.DOI ? `https://doi.org/${w.DOI}` : null,
        resumen: limpiarResumenCrossref(w.abstract),
        anio: w.published?.["date-parts"]?.[0]?.[0],
        autores: (w.author || []).map((a) => [a.given, a.family].filter(Boolean).join(" ")),
        _fuente: "crossref",
      }))
      .filter((p) => p.titulo && p.url && p.resumen && !existentes.has(p.url))
      .slice(0, maxResultados);
    return { papers, error: null };
  } catch (err) {
    return { papers: [], error: err.message || String(err) };
  }
}

// La búsqueda de Stack Exchange exige que estén TODAS las palabras, así que
// se usan una o dos por tema en vez de la frase larga de los catálogos.
const CONSULTA_STACKEXCHANGE = {
  "volatility-research": "volatility forecasting", "return-predictability": "momentum",
  "mean-reversion": "mean reversion", "market-regimes": "regime", "market-anomalies": "anomaly",
  "factor-research": "factor", "financial-ml": "machine learning", "portfolio-construction": "portfolio optimization",
  "liquidity-microstructure": "liquidity", "seasonality-calendar": "seasonality",
  "cross-asset-momentum": "trend following", "sentiment-text": "sentiment",
};
const STACKEXCHANGE_API = "https://api.stackexchange.com/2.3/search/advanced";

function textoPlano(html) {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Quinta fuente externa (2026-12-31, a pedido del usuario): preguntas de
 *  Quant Stack Exchange con respuesta y buena puntuación. API pública sin
 *  llave; contenido CC BY-SA, se guarda con su enlace. */
async function buscarFuentesStackExchange({ dominio, maxResultados, existentes }) {
  const hace = new Date();
  hace.setFullYear(hace.getFullYear() - 5);
  const params = new URLSearchParams({
    site: "quant", q: CONSULTA_STACKEXCHANGE[dominio.id] || "trading strategy", answers: "1", order: "desc",
    sort: "votes", pagesize: "40", filter: "withbody", fromdate: String(Math.floor(hace.getTime() / 1000)),
  });
  try {
    const res = await fetch(`${STACKEXCHANGE_API}?${params.toString()}`);
    if (!res.ok) throw new Error(`Stack Exchange API respondió ${res.status}`);
    const data = await res.json();
    const papers = (data.items || [])
      .filter((q) => q.score >= 2)
      .map((q) => ({
        titulo: textoPlano(q.title),
        url: q.link,
        resumen: textoPlano(q.body).slice(0, 2000),
        _fuente: "stackexchange",
      }))
      .filter((p) => p.titulo && p.url && p.resumen && !existentes.has(p.url))
      .slice(0, maxResultados);
    return { papers, error: null };
  } catch (err) {
    return { papers: [], error: err.message || String(err) };
  }
}

const SYSTEM_BUSQUEDA_WEB = `Eres el investigador de AQR en la etapa DISCOVER. arXiv no tiene nada nuevo que ofrecer en este
tema ahora mismo (falló, o ya no tiene papers recientes sin ver), así que buscas en la web con tu herramienta de
búsqueda. Busca papers o artículos recientes y reales sobre finanzas cuantitativas en el tema dado.

Reglas estrictas:
- SOLO puedes reportar una fuente cuya URL haya aparecido literalmente en los resultados de tu propia búsqueda.
  Nunca inventes una URL o un título que no hayas visto en los resultados.
- Si la búsqueda no encontró nada relevante, repórtalo vacío — no fuerces resultados.

Después de buscar, responde ÚNICAMENTE con JSON:
{"fuentes": [{"titulo": "...", "url": "...", "resumen": "de qué trata, en 1-2 frases, basado en lo que viste"}]}`;

/** Fallback cuando arXiv falla (rate limit, caído): usa el tool de
 *  búsqueda web de Claude para encontrar fuentes reales. Cada URL que
 *  Claude reporta se valida contra las URLs que de verdad devolvió la
 *  búsqueda (defensa adicional contra alucinación, no solo el prompt). */
async function buscarFuentesWeb({ dominio, maxResultados, existentes, busquedaEspecifica }) {
  const perfil = { tipo: "analisis_datos", complejidad: "media" };
  const decision = elegirModelo(perfil);
  const taskId = globalThis.crypto.randomUUID();

  const tema = busquedaEspecifica || dominio.query.replace(/cat:[\w.]+ AND /, "");
  const r = await llamarClaude({
    taskId,
    tipoTarea: "analisis_datos",
    tier: decision.tier,
    system: SYSTEM_BUSQUEDA_WEB,
    messages: [{
      role: "user",
      content: `Busca hasta ${maxResultados} papers/artículos recientes (idealmente últimos 2-3 meses) sobre: ${tema}.

Haz al menos una de tus búsquedas acotada a "site:academia.edu" sobre este mismo tema (a pedido del usuario, 2026-12-29 -- academia.edu bloquea el acceso automatizado directo con un reto anti-bot de Cloudflare, así que no se puede consultar como fuente dedicada; esta búsqueda web es la única vía viable). Importante: academia.edu es autopublicación sin arbitraje -- cualquier usuario sube ahí lo que quiera, sin revisión por pares ni control editorial -- así que si reportas un resultado de ese dominio, es aún más estricto exigir que su URL exacta haya aparecido en los resultados reales de tu búsqueda (nunca la inventes), y evalúa con más escepticismo si el documento parece un paper serio (metodología, datos, autor identificable) antes de incluirlo.`,
    }],
    maxTokens: 1500,
    razonRouting: decision.razon,
    tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }],
  });

  if (!r.ok) {
    return { papers: [], costoUsd: r.costoUsd || 0, error: r.error || `API respondió ${r.status}` };
  }

  const urlsReales = new Set(
    (r.content || [])
      .filter((b) => b.type === "web_search_tool_result")
      .flatMap((b) => (Array.isArray(b.content) ? b.content : []))
      .filter((c) => c.type === "web_search_result" && c.url)
      .map((c) => c.url)
  );

  const inicio = r.text.indexOf("{");
  const fin = r.text.lastIndexOf("}");
  if (inicio === -1 || fin === -1) {
    return { papers: [], costoUsd: r.costoUsd, error: "Respuesta sin JSON interpretable." };
  }
  let parsed;
  try {
    parsed = JSON.parse(r.text.slice(inicio, fin + 1));
  } catch {
    return { papers: [], costoUsd: r.costoUsd, error: "JSON inválido." };
  }

  const papers = (parsed.fuentes || [])
    .filter((f) => f.url && urlsReales.has(f.url) && !existentes.has(f.url))
    .slice(0, maxResultados);

  return { papers, costoUsd: r.costoUsd, error: null };
}

/** Corre la etapa DISCOVER de un ciclo real: elige un dominio, consulta
 *  arXiv, y registra como fuentes nuevas las que no existían ya (dedupe
 *  por URL vía `existentes`). Si arXiv falla, cae a búsqueda web vía
 *  Claude (marcado explícitamente como tal). Devuelve las insertadas. */
export async function descubrirFuentes({ sessionId, maxResultados = 3, existentes = new Set(), dominioForzado = null, ultimaDecision = null }) {
  const { dominio, origenSeleccion, explicito } = elegirDominio(dominioForzado, ultimaDecision);
  // Cuando DECIDE escribió una frase de búsqueda específica (ver
  // decide.js), se usa para afinar la consulta a los catálogos en vez de
  // la búsqueda genérica del dominio -- ver nota al inicio del archivo
  // sobre por qué el dominio solo no bastaba para recomendaciones
  // puntuales (ej. "extender el HAR de AQR-056 con semivarianza"
  // terminaba en cualquier paper de "volatility-research").
  const busquedaEspecifica = typeof ultimaDecision?.busqueda_especifica === "string" && ultimaDecision.busqueda_especifica.trim()
    ? ultimaDecision.busqueda_especifica.trim()
    : null;

  // Fuente 0, antes que nada: la bitácora de decisiones real del motor de
  // trading algorítmico de jgonzalez.app (ver nota arriba). Es
  // domain-agnostic (no se filtra por `dominio`, a diferencia de las
  // fuentes externas) porque las ~13 entradas relevantes son evidencia
  // puntual de este sitio, no un catálogo organizado por tema académico.
  let papers = [];
  let fuenteDescubrimiento = null;
  let costoLlmUsd = 0;

  // Las internas no están organizadas por tema: si se pidió un dominio
  // concreto, se saltan para no ignorar el pedido.
  const interna = explicito ? { papers: [] } : buscarFuentesInternas({ maxResultados, existentes });
  if (interna.papers.length > 0) {
    papers = interna.papers;
    fuenteDescubrimiento = "interno_jgonzalez";
  }

  // Las 4 fuentes externas gratuitas se consultan EN PARALELO (antes era
  // fallback secuencial: la primera con algo nuevo ganaba, y en la
  // práctica eso era casi siempre arXiv, que rara vez se queda sin
  // papers nuevos en un dominio -- confirmado en producción el
  // 28-dic-2026 a pedido del usuario). Ahora se combinan.
  let arxivError = null, openAlexError = null, semanticScholarError = null, crossrefError = null;
  if (papers.length === 0) {
    const [arxiv, openAlex, semanticScholar, crossref, stackExchange] = await Promise.all([
      buscarFuentesArxiv({ dominio, maxResultados, existentes, busquedaEspecifica }),
      buscarFuentesOpenAlex({ dominio, maxResultados, existentes, busquedaEspecifica }),
      buscarFuentesSemanticScholar({ dominio, maxResultados, existentes, busquedaEspecifica }),
      buscarFuentesCrossref({ dominio, maxResultados, existentes, busquedaEspecifica }),
      buscarFuentesStackExchange({ dominio, maxResultados, existentes }),
    ]);
    arxivError = arxiv.error;
    openAlexError = openAlex.error;
    semanticScholarError = semanticScholar.error;
    crossrefError = crossref.error;

    // Dedupe por URL exacta Y por título normalizado (el mismo paper
    // puede estar indexado en más de un catálogo con URLs distintas --
    // ej. la versión arXiv y la versión publicada con DOI en Crossref).
    const normalizarTitulo = (t) => (t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const urlsVistas = new Set();
    const titulosVistos = new Set();
    const porFuente = [arxiv.papers, stackExchange.papers, openAlex.papers, semanticScholar.papers, crossref.papers].map(
      (lista) => lista.filter((p) => {
        const tituloNorm = normalizarTitulo(p.titulo);
        if (urlsVistas.has(p.url) || titulosVistos.has(tituloNorm)) return false;
        urlsVistas.add(p.url);
        titulosVistos.add(tituloNorm);
        return true;
      })
    );

    // Intercalado round-robin entre catálogos (uno de cada, por turnos)
    // para que ningún catálogo domine la mezcla final.
    const maxLen = Math.max(0, ...porFuente.map((l) => l.length));
    for (let i = 0; i < maxLen && papers.length < maxResultados; i++) {
      for (const lista of porFuente) {
        if (lista[i] && papers.length < maxResultados) papers.push(lista[i]);
      }
    }
    if (papers.length > 0) {
      const fuentesUsadas = [...new Set(papers.map((p) => p._fuente))];
      fuenteDescubrimiento = fuentesUsadas.join("+");
    }
  }

  // Última opción, la única que cuesta tokens de LLM: búsqueda web de
  // Claude. Solo se llega aquí si las 4 fuentes gratuitas, juntas, no
  // tuvieron NADA nuevo.
  if (papers.length === 0) {
    const web = await buscarFuentesWeb({ dominio, maxResultados, existentes, busquedaEspecifica });
    costoLlmUsd = web.costoUsd;
    if (web.papers.length > 0) {
      papers = web.papers.map((p) => ({ ...p, _fuente: "web_search" }));
      fuenteDescubrimiento = "web_search (claude)";
    } else if (web.error && arxivError && openAlexError && semanticScholarError && crossrefError) {
      // Las cinco fuentes fallaron de verdad (no "sin nada nuevo", sino
      // error real en las cinco): se reporta todo, no se inventa ningún
      // resultado.
      throw new Error(`arXiv: ${arxivError}; OpenAlex: ${openAlexError}; Semantic Scholar: ${semanticScholarError}; Crossref: ${crossrefError}; búsqueda web: ${web.error}`);
    }
    // Cualquier otro caso (alguna fuente funcionó bien pero sin nada
    // nuevo, ninguna encontró nada) no es un error: se deja papers=[] y
    // el ciclo lo reporta como "sin fuente nueva", igual que siempre.
  }

  const LICENCIA_POR_FUENTE = {
    interno_jgonzalez: "Contenido propio de jgonzalez.app — bitácora de decisiones real del motor de trading algorítmico, con cifras documentadas (nunca inventadas) sobre lo que funcionó o no en producción/paper",
    arxiv: "arXiv.org — metadata pública vía API oficial, solo resumen y enlace",
    openalex: "OpenAlex — metadata pública vía API oficial (openalex.org), solo resumen y enlace",
    semantic_scholar: "Semantic Scholar — metadata pública vía API oficial (semanticscholar.org), solo resumen y enlace",
    stackexchange: "Quant Stack Exchange — pregunta vía API oficial, contenido CC BY-SA, con enlace al original",
    crossref: "Crossref — metadata pública vía API oficial (crossref.org), solo resumen y enlace",
    web_search: "Hallado vía búsqueda web de Claude (las fuentes gratuitas no tenían nada nuevo en este tema) — URL verificada contra el resultado real de búsqueda",
  };

  const insertadas = [];
  for (const p of papers) {
    const fuente = await registrarFuente({
      sessionId,
      titulo: p.titulo,
      url: p.url,
      tipo: ["interno_jgonzalez", "stackexchange"].includes(p._fuente) ? "otro" : "paper",
      licencia: LICENCIA_POR_FUENTE[p._fuente] || LICENCIA_POR_FUENTE.web_search,
      resumen: conDatosDePublicacion(p),
    });
    insertadas.push(fuente);
  }
  return {
    dominio: dominio.id, origenSeleccion, busquedaEspecifica, encontrados: papers.length, insertadas,
    fuenteDescubrimiento, costoLlmUsd, arxivError, openAlexError, semanticScholarError, crossrefError,
  };
}
