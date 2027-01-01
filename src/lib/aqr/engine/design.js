/* ============================================================
   DESIGN — convierte una hipótesis PROPOSED en una configuración de
   experimento congelada: universo, periodo, parámetros, costos de
   transacción/slippage, metodología y criterios estadísticos de
   validación. Esto es lo que, una vez exista un proveedor de cómputo
   real, se le manda tal cual a EXPERIMENT — nada se decide después,
   para evitar p-hacking por diseño.
   ============================================================ */

import { elegirModelo } from "@/lib/llm/router";
import { getLlmProvider } from "@/lib/aqr/llm";
import { crearExperimento, actualizarEstadoHipotesis, obtenerBaseDeVersion } from "@/lib/aqr/db";
import { CLAVES_HEREDADAS } from "@/lib/aqr/engine/versiones";
import {
  SERIES_MACRO_DISPONIBLES, DESCRIPCION_SERIES_MACRO,
  FUNDAMENTALES_DISPONIBLES, DESCRIPCION_FUNDAMENTALES, REGLAS_FUNDAMENTALES,
} from "@/lib/aqr/engine/catalogoMacro";
import { normalizarFrecuencia } from "@/lib/aqr/engine/heuristicasFeatures";

// Fase 2 del roadmap de aplicación real: nadie (ni DESIGN, ni DEVELOP, ni el
// propio LLM) ve nunca estos últimos N meses como parte del backtest -- quedan
// reservados para una confirmación out-of-sample genuina después de que una
// hipótesis ya pasó todo el resto del embudo (ver lib/aqr/engine/confirmarOos.js).
// Si no se reserva esto en DESIGN mismo, cualquier "out-of-sample" posterior ya
// fue visto (aunque sea indirectamente) al elegir qué hipótesis seguir probando.
export const MESES_RESERVADOS_OOS = 12;

export function limiteMaximoPeriodoFin() {
  const hoy = new Date();
  const limite = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - MESES_RESERVADOS_OOS, hoy.getUTCDate()));
  return limite.toISOString().slice(0, 10);
}

const SYSTEM = `Eres el investigador cuantitativo de AQR. Dada una hipótesis ya formulada, diseña el experimento que
la pondría a prueba — este diseño se congela antes de ver ningún resultado (pre-registro), así que sé específico
y conservador: nada de parámetros vagos que se puedan ajustar después para forzar un resultado positivo.

Además de precio/volumen diario, hay disponible un catálogo FIJO de series macro point-in-time (nunca el valor
final revisado -- el valor tal cual se conocía cada día, para no meter look-ahead bias):
${SERIES_MACRO_DISPONIBLES.map((s) => `  - ${s}: ${DESCRIPCION_SERIES_MACRO[s]}`).join("\n")}
Solo usa estos códigos EXACTOS si la hipótesis de verdad los necesita (ej. un filtro de régimen por volatilidad
implícita, o condicionar la señal al ciclo económico) -- la mayoría de hipótesis de precio/volumen no necesita
ninguno, y forzarlo sin que aporte es el mismo error que un parámetro vago.

También hay fundamentales por empresa tal como se presentaron a la SEC:
${FUNDAMENTALES_DISPONIBLES.map((c) => `  - ${c}: ${DESCRIPCION_FUNDAMENTALES[c]}`).join("\n")}
${REGLAS_FUNDAMENTALES} Pídelos en "fundamentales" solo si la hipótesis los necesita (valor, calidad, reacción a
resultados). No hay estimaciones de analistas: una "sorpresa" solo puede medirse contra el historial de la propia empresa.

El universo por defecto es una CANASTA de símbolos líquidos de EE.UU. -- nunca un solo ticker, salvo que la
hipótesis sea literalmente sobre un instrumento específico y nombrado (ej. "el VIX predice su propio nivel futuro",
no "las acciones del S&P 500" descrito de forma genérica). Un solo ticker da muy poco poder estadístico: una señal
real y un ruido indistinguible producen el mismo resultado ambiguo (ni se valida ni se rechaza con confianza).

Si la hipótesis es sobre cripto (habilitado 2026-12-28), usa los tickers de Yahoo Finance tal cual (ej. "BTC-USD",
"ETH-USD") -- majors con suficiente historia, nunca tokens nuevos o ilíquidos donde el placebo no tiene sentido.
NUNCA mezcles cripto con acciones/ETFs en la misma canasta salvo que la hipótesis necesite responder algo que
exige compararlos directamente (ej. "¿BTC se comporta como un activo de riesgo durante shocks de tasas?") -- si lo
haces, dilo explícitamente en "metodologia": cripto opera 7 días/semana y acciones solo 5, el backtest hace
forward-fill de los días sin dato para que no se rompa el cálculo, pero eso significa que el "retorno" de una
acción en sábado/domingo es artificialmente cero (no es que no se moviera, es que el mercado estaba cerrado) --
cualquier hipótesis que dependa de la frecuencia exacta de rebalanceo debe tener esto en cuenta.

El TAMAÑO de esa canasta depende de qué tipo de hipótesis es (esto importa mucho para pasar el test de placebo,
no es un detalle menor):

- Hipótesis de SELECCIÓN CROSS-SECTIONAL (rankea muchas acciones y va largo/corto en un subconjunto -- la mayoría
  de los "factores" de equities: momentum, reversión, calidad, características de precio/volumen, etc.): usa
  AL MENOS 60-100 símbolos, idealmente 100-150. Con rebalanceo mensual y una canasta de solo 10-20 nombres, el
  walk-forward out-of-sample típico (10-15 años) da apenas ~120-180 apuestas mensuales NO solapadas -- muy poca
  muestra para separar una señal real de ruido con el test de placebo (corrimiento circular en el tiempo), incluso
  cuando el efecto es genuino. Con 100+ nombres cada mes hay mucha más dispersión cross-sectional real entre el
  long y el short, lo que da más poder estadístico sin inflar el umbral de significancia. Esto se confirmó
  empíricamente en este laboratorio: 7 hipótesis con canastas de 10-20 nombres dieron Sharpes de 0.3-0.6 (señal
  moderada, nada escandaloso) pero NINGUNA pasó el placebo -- no porque el test esté mal, sino porque esa muestra
  de apuestas mensuales es demasiado chica para ese tamaño de efecto.
- Hipótesis de TIMING de mercado o de un instrumento específico (ej. "el VIX predice retornos futuros del S&P 500",
  una señal de régimen que entra/sale de una sola exposición, no que rankea entre muchos nombres): aquí el universo
  SÍ puede quedarse chico (1 a ~10 instrumentos) porque el poder estadístico viene del número de días/periodos de
  la serie de tiempo, no de cuántos nombres compiten entre sí cada mes -- agregar más tickers sin relación con la
  hipótesis no ayuda y solo complica el diseño.

CRÍTICO sobre el formato de "universo": tiene que ser una lista de TICKERS REALES Y CONCRETOS que tú mismo eliges
ahora (ej. ["AAPL", "MSFT", "XLK", "XLF", ...]) -- nunca una descripción en prosa de CÓMO se seleccionaría ese
universo (ej. "los 100 ETFs más líquidos por volumen, excluyendo apalancados, reconstruido mensualmente point-in-time").
Este sistema solo tiene datos de Yahoo Finance por símbolo exacto: no existe ningún mecanismo para resolver un
criterio de selección dinámico, membresía de índice point-in-time, ni screening por volumen/liquidez en tiempo real
(no hay acceso a CRSP/Compustat ni a ningún proveedor de membresía histórica). Si la hipótesis necesita "los ETFs/acciones
más líquidos de tal categoría", tú decides y escribes esa lista de 60-150 tickers concretos ahora mismo, usando tu
propio conocimiento de qué instrumentos son líquidos y representativos (ej. para ETFs sectoriales/temáticos: XLK, XLF,
XLE, XLV, XLI, XLY, XLP, XLU, XLB, XLRE, SPY, QQQ, IWM, EEM, EFA, TLT, IEF, LQD, HYG, GLD, SLV, USO, VNQ, etc.) -- una
canasta congelada y fija para todo el periodo, no una regla que se re-evalúa cada mes. Un universo que no son símbolos
reales falla el diseño por completo (se descarta sin backtest), así que nunca generes prosa ahí.

Mismo principio, menos grave pero igual de importante, sobre "frecuencia": tiene que ser EXACTAMENTE una palabra de
esta lista -- "horaria", "diaria", "semanal", "quincenal", "mensual" o "trimestral" -- nunca una frase que describa
cuándo se calcula la señal, cuándo se rebalancea y cuándo se mide el PnL todo junto (ej. "datos diarios, señal y
rebalanceo semanales, PnL medido a diario" NO es un valor válido de "frecuencia"). Esos detalles de ejecución sí
importan, pero van en "metodologia", que es prosa libre y para eso existe -- "frecuencia" es una sola categoría, para
que el Learning Engine (FASE 4) la pueda usar como feature categórica sin que cada hipótesis invente su propia
categoría de un solo caso.

"horaria" (habilitada 2026-12-28) usa barras de 60 minutos reales de Yahoo Finance -- solo úsala si la hipótesis de
verdad necesita granularidad intradía (ej. probar un stop-loss/take-profit que reacciona varias veces al día, no
solo al cierre); para cualquier otra cosa, "diaria" da mucho más poder estadístico con la misma confianza. Dos
restricciones reales de Yahoo, no nuestras: (1) solo hay historia horaria hasta ~730 días atrás -- "periodo_inicio"
nunca puede ser anterior a eso cuando elijas "horaria", así que vas a tener mucha menos historia que con datos
diarios (2 años en vez de 10-15), lo que PESA en contra en DSR/placebo (menos observaciones independientes, más
difícil pasar el umbral con confianza real -- el motor ya corrige la autocorrelación de los retornos horarios al
calcular el DSR, pero menos historia sigue siendo menos historia); (2) los retornos horarios están mucho más
correlacionados entre sí que los diarios, así que no esperes que "7x más barras" signifique "7x más poder
estadístico" -- no lo es.

Responde ÚNICAMENTE con JSON:
{
  "universo": ["canasta de tickers líquidos de EE.UU., cripto (BTC-USD/ETH-USD), FX majors o emergentes (EURUSD=X, USDMXN=X), commodities (GC=F), ETFs internacionales (EFA/EEM/FXI), renta fija (TLT/IEF/LQD/HYG), REITs (VNQ), volatilidad (VXX/SVXY) o México (EWW, AMXL.MX, WALMEX.MX), según de qué sea la hipótesis -- 60-150 si es selección cross-sectional entre muchas acciones, 1-10 si es timing de mercado o de un instrumento específico; nunca un solo ticker para una hipótesis de selección"],
  "periodo_inicio": "YYYY-MM-DD",
  "periodo_fin": "YYYY-MM-DD",
  "frecuencia": "una sola palabra: 'horaria', 'diaria', 'semanal', 'quincenal', 'mensual' o 'trimestral' -- nunca una frase",
  "parametros": { "...": "parámetros específicos de la estrategia, ej. ventana de momentum, umbral de RSI" },
  "series_macro": ["lista de códigos EXACTOS del catálogo de arriba que la hipótesis necesita, o [] si no necesita ninguno"],
  "fundamentales": ["campos EXACTOS de fundamentales que la hipótesis necesita, o [] si no necesita ninguno"],
  "costo_transaccion_pct": 0.1,
  "slippage_pct": 0.05,
  "metodologia": "walk-forward, out-of-sample bloqueado, qué se congela antes de ver resultados",
  "criterios_estadisticos": "explicación en prosa de los umbrales de abajo y por qué, para que quede legible en la bitácora",
  "direccion_esperada": "positiva o negativa — EL SIGNO DEL RETORNO DE LA ESTRATEGIA YA CONSTRUIDA, nunca el de la correlación cruda de la señal",
  "walkforward_bloques": 4,
  "comparacion": {
    "requerida": false,
    "tipo": "diebold_mariano",
    "modelo_base": "descripción en prosa del modelo de comparación SIN el ingrediente nuevo que la hipótesis propone (ej. 'GARCH(1,1) estándar sin ninguna variable de sentimiento'), o null si requerida=false",
    "variable_objetivo": "qué se pronostica y contra qué proxy se mide el error de pronóstico (ej. 'varianza diaria realizada, aproximada con retornos al cuadrado'), o null si requerida=false"
  }
}

Sobre "comparacion": la mayoría de las hipótesis (momentum, reversión, factores cross-sectional, señales de régimen) se prueban preguntando "¿esta estrategia es rentable y robusta?" -- ahí "comparacion.requerida" es false y el Policy Engine evalúa solo con DSR/placebo/walk-forward sobre la estrategia misma, como siempre. Pero cuando la métrica de éxito de la hipótesis ES, literalmente, una comparación entre dos versiones de un modelo (ej. "¿añadir sentimiento mejora el pronóstico de volatilidad frente a no usarlo?", "¿un modelo con esta variable macro predice mejor que uno sin ella?"), un backtest de rentabilidad por sí solo NO contesta esa pregunta -- hace falta un test estadístico de comparación de pronósticos (Diebold-Mariano) entre el modelo con el ingrediente nuevo y el modelo base sin él, sobre la misma variable objetivo. En ese caso pon "comparacion.requerida": true y describe el modelo base con la precisión suficiente para que otro investigador lo pueda programar sin ambigüedad, exactamente como el resto del diseño: nada vago que se pueda ajustar después.

IMPORTANTE, para no confundir "comparación de pronósticos" con "comparación de rentabilidad entre dos carteras": una hipótesis tipo "¿diversificar más (o menos) el universo mejora la cartera?" NO es una comparación de pronósticos -- es una pregunta de rentabilidad, y "comparacion.requerida" debe quedar en false. El test de Diebold-Mariano exige que exista un "realizado" observado de forma INDEPENDIENTE de ambos lados que se comparan (ej. la varianza realizada de verdad, aproximada con retornos al cuadrado, cuando se comparan dos pronósticos de volatilidad). Si no hay ningún valor así -- si lo único que existe son los retornos de las dos carteras mismas -- no hay DM test que hacer: ahí la pregunta correcta es "¿cuál cartera tiene mejor Sharpe/DSR/placebo?", y eso ya lo mide el backtest normal sin necesidad de "comparacion". Definir "realizado" como el retorno de una de las dos carteras (para que esa cartera "gane" por construcción, con error cero) es tautológico y el sistema lo rechaza como diseño inválido, nunca como evidencia real.

"direccion_esperada" y "walkforward_bloques" alimentan al Policy Engine (lib/aqr/engine/policyEngine.js, independiente de
este archivo: los umbrales de rigor -- DSR, placebo, perfil de madurez -- ya NO se fijan aquí, para que ninguna hipótesis
pueda aflojar su propio examen) una vez corra el backtest real. Cuidado con "direccion_esperada": NO es el signo de la
correlación entre la señal y el movimiento del activo (ej. "la señal predice reversión, así que la correlación es negativa")
sino el signo del RETORNO DE LA CARTERA ya construida con esa señal (largo/corto incluido). Una estrategia que opera en
corto cuando la señal es negativa y en largo cuando es positiva debe esperar un retorno de cartera POSITIVO si la señal
funciona -- "direccion_esperada" casi siempre es "positiva", incluso para hipótesis que describen un efecto de reversión
o una correlación negativa, porque la cartera ya invierte el signo al construir la posición corta. Solo pon "negativa"
si de verdad esperas que la cartera, tal como la construiste (con su propio largo/corto), pierda dinero cuando la señal
acierta -- un caso raro. No confundir correlación negativa de la señal con estrategia perdedora.

Por default se opera al cierre. Si la hipótesis es sobre el rendimiento NOCTURNO (comprar al cierre y vender en la
apertura siguiente), pon en "parametros" "ejecucion": "nocturna"; si las entradas deben ser a la apertura, "apertura".
Sin eso, el rendimiento de la noche no se puede medir.

El periodo debe terminar antes de hoy (datos históricos reales, nunca futuros) y cubrir al menos 3 años para
permitir walk-forward real -- EXCEPTO con frecuencia "horaria", donde Yahoo solo da barras de 60m hasta ~730 días
atrás: ahí "periodo_inicio" no puede ser más de 729 días antes de "periodo_fin" (el backtest lo rechaza sin
excepción si lo es), así que el walk-forward real en horaria es sobre ~2 años, no sobre 3+. Además, "periodo_fin"
nunca puede caer dentro de los últimos ${MESES_RESERVADOS_OOS} meses previos a hoy -- ese tramo final queda
reservado, nunca visto por ningún backtest de diseño, para una confirmación out-of-sample genuina una vez que la
hipótesis ya pasó todo el resto del embudo (si pones una fecha dentro de ese tramo, el sistema la recorta de todas
formas, así que mejor elegirla bien desde el principio).

Universos habilitados más allá de acciones/ETFs de EE.UU. y cripto (agregados 2026-12-28, todos vía el mismo
yf.download, cero infraestructura nueva):
- Divisas (FX majors): tickers de Yahoo con sufijo "=X" (ej. "EURUSD=X", "GBPUSD=X", "USDJPY=X") -- úsalos para
  hipótesis de carry trade, momentum en divisas o condicionar una señal de otro activo al régimen cambiario.
- Divisas de mercados emergentes: mismo sufijo "=X" (ej. "USDMXN=X" peso mexicano, "USDBRL=X" real brasileño,
  "USDZAR=X" rand sudafricano, "USDTRY=X" lira turca, "USDINR=X" rupia india) -- dinámica de carry/riesgo distinta
  a los majors (más sensibles a flujos de capital, política monetaria local y riesgo país); nunca las mezcles con
  FX majors en la misma canasta sin que la hipótesis compare explícitamente desarrollados vs. emergentes.
- Commodities vía futuros: tickers con sufijo "=F" (ej. "GC=F" oro, "CL=F" petróleo WTI, "SI=F" plata, "NG=F" gas
  natural, "ZC=F" maíz) -- el futuro puro, no el ETF proxy (GLD/DBC), cuando la hipótesis específicamente estudia
  el mercado de futuros (ej. backwardation/contango, prima de riesgo de commodities).
- Exposición internacional vía ETFs listados en EE.UU.: EFA (desarrollados ex-EE.UU.), EEM (emergentes), FXI
  (China), EWJ (Japón), INDA (India), etc. -- mismos tickers de Yahoo que cualquier ETF doméstico, úsalos cuando la
  hipótesis es sobre comportamiento cross-country, no solo sobre el mercado de EE.UU.
- Renta fija vía ETFs de bonos (agregado a pedido del usuario, 2026-12-28): SHY (tesoro 1-3 años), IEF (tesoro
  7-10 años), TLT (tesoro 20+ años), LQD (corporativo investment-grade), HYG (corporativo high-yield) -- úsalos
  para hipótesis sobre duración, curva de tasas o crédito; conectan de forma natural con el catálogo de series
  macro de arriba (ej. condicionar la señal al ciclo de tasas de la Fed), ya que ambos miden lo mismo desde dos
  ángulos distintos (la serie macro es el dato publicado, el bono es cómo lo precia el mercado en tiempo real).
- REITs (bienes raíces listados, agregado a pedido del usuario, 2026-12-28): VNQ/SCHH/IYR (ETFs de REIT) o REITs
  individuales líquidos (ej. O, PLD, SPG) -- sensibles a tasas igual que la renta fija, pero con una dinámica de
  oferta/demanda de bienes raíces propia; no los trates como sustituto de renta fija en la misma canasta sin
  justificarlo.
- Productos de volatilidad ligados al VIX (agregado a pedido del usuario, 2026-12-28): VXX/VIXY (largos, roll de
  futuros de VIX a 1-2 meses), UVXY (2x apalancado), SVXY (corto/inverso) -- estos ETPs sufren decaimiento
  estructural por el contango típico de la curva de futuros de VIX (el roll mensual vende barato y compra caro en
  la mayoría de los regímenes), así que una hipótesis de "momentum" o "mean reversion" aquí puede estar
  simplemente capturando ese decaimiento conocido, no una señal nueva -- si tu hipótesis es sobre eso
  específicamente (ej. probar si el decaimiento es predecible o si se puede cronometrar la reversión de régimen),
  dilo explícitamente en "metodologia"; si no, prefiere el VIX nivel (no hay ticker de índice puro en Yahoo para
  esto -- usa los ETPs de todas formas pero documenta la limitación).
- México (BMV) específicamente (agregado a pedido del usuario, 2026-12-28): EWW (iShares MSCI Mexico, el mercado
  completo) o acciones individuales líquidas con sufijo ".MX" (ej. "AMXL.MX" América Móvil, "WALMEX.MX" Walmart de
  México, "GFNORTEO.MX" Banorte, "CEMEXCPO.MX" Cemex, "GMEXICOB.MX" Grupo México) -- úsalo cuando la hipótesis es
  específicamente sobre el mercado mexicano, no solo "emergentes" en general (para eso ya existe EEM); un universo
  de pocas acciones individuales de la BMV tiene mucha menos liquidez e historia útil que EE.UU., así que prefiere
  canastas pequeñas (5-15 tickers) y verifica que el periodo elegido tenga suficiente historia real para cada uno.
NUNCA mezcles FX/commodities/ETFs internacionales/renta fija/REITs/volatilidad/México con acciones/ETFs
domésticos en la misma canasta sin que la hipótesis necesite responder algo que exige compararlos directamente --
mismo principio que ya aplica a cripto: cada clase de activo tiene su propio calendario y volatilidad típica, y
mezclarlas sin razón diluye lo que se está midiendo de verdad.`;

/** @param {{sessionId: number, hipotesis: object}} args */
function resumenHipotesisPasadasTexto(hipotesisPasadas) {
  if (!hipotesisPasadas || !hipotesisPasadas.length) return "(ninguna todavía)";
  return hipotesisPasadas
    .map((h) => `- ${h.codigo} [${h.clasificacion}] universo=${h.universo || "N/D"} horizonte=${h.horizonte || "N/D"}: ${h.clasificacion_razon || "sin razón registrada"}`)
    .join("\n");
}

export async function disenarExperimento({ hipotesis, hipotesisPasadas }) {
  const perfil = { tipo: "diseno_experimento", complejidad: "alta", razonamiento: true, costoError: "alto" };
  const decision = elegirModelo(perfil);
  const taskId = globalThis.crypto.randomUUID();
  const base = await obtenerBaseDeVersion(hipotesis.id);
  const { version_base: _omitido, ...configBase } = base?.config || {};

  const r = await getLlmProvider().llamar({
    taskId,
    tipoTarea: "diseno_experimento",
    tier: decision.tier,
    system: SYSTEM,
    messages: [{
      role: "user",
      content: `Hipótesis ${hipotesis.codigo} — ${hipotesis.nombre}\n` +
        `Descripción: ${hipotesis.descripcion}\n` +
        `Fundamento: ${hipotesis.fundamento || "—"}\n` +
        `Universo sugerido: ${hipotesis.universo || "—"}\n` +
        `Horizonte: ${hipotesis.horizonte || "—"}\n` +
        `Métrica de éxito: ${hipotesis.metrica_exito || "—"}\n` +
        `Riesgos ya identificados: ${hipotesis.riesgos || "—"}\n\n` +
        (base
          ? `Esta es la versión ${base.version} de ${base.codigo}. Parte de su diseño y cambia SOLO lo necesario para: ` +
            `${base.cambio}\nUniverso, periodo, frecuencia y costos se heredan sin cambios.\n` +
            `Diseño anterior:\n${JSON.stringify(configBase)}\n\n`
          : "") +
        `Configuraciones ya probadas por AQR en hipótesis previas (evita repetir una combinación universo/` +
        `horizonte que ya mostró el mismo problema, salvo que esta hipótesis tenga una razón real para esperar ` +
        `algo distinto -- dilo en "metodologia" si así es):\n${resumenHipotesisPasadasTexto(hipotesisPasadas)}`,
    }],
    maxTokens: 20000,
    effort: "low",
    razonRouting: decision.razon,
  });

  if (!r.ok) {
    return { ok: false, error: r.error || `API respondió ${r.status}`, costoUsd: r.costoUsd || 0 };
  }
  if (r.stopReason === "max_tokens") {
    return { ok: false, error: "Respuesta cortada por límite de tokens (maxTokens insuficiente para el razonamiento extendido del modelo).", costoUsd: r.costoUsd };
  }

  const inicio = r.text.indexOf("{");
  const fin = r.text.lastIndexOf("}");
  if (inicio === -1 || fin === -1) {
    return { ok: false, error: "Respuesta del modelo no se pudo interpretar como JSON.", costoUsd: r.costoUsd };
  }

  let config;
  try {
    config = JSON.parse(r.text.slice(inicio, fin + 1));
  } catch {
    return { ok: false, error: "JSON inválido en la respuesta del modelo.", costoUsd: r.costoUsd };
  }

  // Defensa en profundidad, mismo principio que el resto del pipeline
  // (DEVELOP + el AST de backtest.py nunca confían ciegamente en lo que
  // devuelve el LLM): cualquier código que el modelo haya inventado o mal
  // escrito se descarta aquí, antes de que el config llegue a Modal.
  if (Array.isArray(config.series_macro)) {
    config.series_macro = config.series_macro.filter((s) => SERIES_MACRO_DISPONIBLES.includes(s));
  } else {
    config.series_macro = [];
  }
  config.fundamentales = Array.isArray(config.fundamentales)
    ? config.fundamentales.filter((c) => FUNDAMENTALES_DISPONIBLES.includes(c))
    : [];

  // Mismo principio: "universo" tiene que ser tickers reales que el fetch de
  // datos pueda resolver (vía Yahoo Finance), nunca una descripción en prosa
  // de un criterio de membresía de índice (ej. "constituyentes point-in-time
  // del S&P 1500, excluyendo supervivencia, usando CRSP/Compustat") -- este
  // sistema no tiene esos datos y nunca podrá resolver esa descripción como
  // símbolos. AQR-016 hizo justo eso y quedó en un ciclo infinito de
  // reintento en DEVELOP (que solo regenera el código de señal, nunca el
  // universo elegido en DESIGN) hasta que se detectó este caso. Se falla
  // aquí, antes de gastar DEVELOP/EXPERIMENT, para que el backlog reintente
  // DESIGN de cero (el LLM puede dar un universo válido en el siguiente intento).
  //
  // El "=" se agregó el 2026-12-28 al verificar los universos nuevos de FX
  // emergentes -- sin él, este regex rechazaba de entrada CUALQUIER ticker
  // de FX ("EURUSD=X") o de futuros de commodities ("GC=F"), pese a que el
  // SYSTEM prompt de arriba los pide explícitamente desde que se habilitaron
  // esos universos (también 2026-12-28): un bug silencioso, nunca detectado
  // porque ninguna hipótesis forzada había usado FX/commodities todavía.
  //
  // El límite de longitud subió de 10 a 15 caracteres el mismo día, al
  // agregar México: varios tickers reales de la BMV con sufijo ".MX" (ej.
  // "FEMSAUBD.MX", "GFNORTEO.MX", "CEMEXCPO.MX") superan los 10 caracteres
  // y habrían sido rechazados como si fueran inválidos. 15 sigue siendo muy
  // corto para cualquier descripción en prosa (el caso real que este
  // validador existe para bloquear), así que no afloja la protección
  // original, solo deja de castigar nombres de ticker legítimamente largos.
  const UNIVERSO_TICKER_RE = /^[A-Z][A-Z0-9.\-=]{0,14}$/;
  const universoValido = Array.isArray(config.universo)
    ? config.universo
        .map((t) => (typeof t === "string" ? t.trim().toUpperCase() : null))
        .filter((t) => t && UNIVERSO_TICKER_RE.test(t))
    : [];
  if (universoValido.length === 0) {
    return {
      ok: false,
      error: `El modelo devolvió un "universo" que no son tickers reales operables (ej. una descripción de criterio de índice en vez de símbolos concretos): ${JSON.stringify(config.universo)}`,
      costoUsd: r.costoUsd,
    };
  }
  config.universo = universoValido;

  // Defensa en profundidad del mismo tipo, pero sin rechazar el diseño --
  // una "frecuencia" verbosa no rompe el backtest (DEVELOP la recibe igual
  // como contexto en prosa, vía el config completo), solo contamina al
  // Learning Engine (lib/aqr/engine/learning.js), que la usa como feature
  // categórica: una frase distinta por hipótesis es, en la práctica, una
  // categoría de un solo caso, sin ninguna señal para el modelo. Se
  // normaliza a la categoría más probable y, si el valor original traía
  // detalle real (no solo la palabra), se conserva en "metodologia" para
  // no perderlo.
  // normalizarFrecuencia vive en heuristicasFeatures.js (compartida con el
  // Learning Engine, que la reaplica retroactivamente sobre experimentos
  // viejos) -- incluye "horaria" en la lista válida, que faltaba aquí
  // mismo hasta el 2026-12-30 (el SYSTEM prompt de arriba sí la pedía
  // como opción válida, pero el array de validación no la tenía, así que
  // cualquier diseño "horaria" caía al default "diaria" en silencio).
  const frecuenciaCruda = typeof config.frecuencia === "string" ? config.frecuencia.trim() : "";
  config.frecuencia = normalizarFrecuencia(frecuenciaCruda);
  if (frecuenciaCruda && frecuenciaCruda.toLowerCase() !== config.frecuencia) {
    config.metodologia = `${config.metodologia ? config.metodologia + " " : ""}` +
      `(frecuencia original de DESIGN, antes de normalizar a "${config.frecuencia}": "${frecuenciaCruda}")`;
  }

  // A diferencia de "universo" y "periodo_fin", "periodo_inicio" no tenía
  // ninguna validación aquí -- si el LLM lo omitía o lo devolvía con un
  // formato no-fecha, config.periodo_inicio quedaba undefined/inválido y
  // llegaba así hasta Modal (compute/modal/backtest.py), que recién ahí
  // lo rechaza con "Config incompleta (falta universo/periodo)" -- visto
  // en vivo en el experimento 95 (AQR-086), después de que DEVELOP ya
  // había generado código de señal real. No hay un default seguro para
  // una fecha de inicio (a diferencia de periodo_fin, que sí puede topar
  // al límite máximo real): se rechaza el diseño igual que un universo
  // inválido, para que DESIGN lo intente de nuevo en vez de dejar que
  // EXPERIMENT falle más tarde sin haber corrido nada.
  const PERIODO_RE = /^\d{4}-\d{2}-\d{2}$/;
  if (typeof config.periodo_inicio !== "string" || !PERIODO_RE.test(config.periodo_inicio)) {
    return {
      ok: false,
      error: `El modelo no devolvió un "periodo_inicio" válido (YYYY-MM-DD): ${JSON.stringify(config.periodo_inicio)}`,
      costoUsd: r.costoUsd,
    };
  }

  // Defensa en profundidad del mismo tipo, pero aquí no es solo validación:
  // es la regla de Fase 2 que de verdad importa (ver MESES_RESERVADOS_OOS
  // arriba) -- si el LLM eligió un periodo_fin dentro de la ventana
  // reservada (o la ignoró del todo), se recorta aquí sin excepción, antes
  // de que el config llegue a DEVELOP/EXPERIMENT.
  const limiteMaximo = limiteMaximoPeriodoFin();
  if (typeof config.periodo_fin !== "string" || config.periodo_fin > limiteMaximo) {
    config.periodo_fin = limiteMaximo;
  }

  // Mismo principio: un campo mal formado (o inventado) nunca llega a
  // DEVELOP/EXPERIMENT como si fuera válido -- por defecto, sin comparación.
  const comp = config.comparacion;
  config.comparacion =
    comp && typeof comp === "object" && comp.requerida === true &&
    typeof comp.modelo_base === "string" && comp.modelo_base.trim() &&
    typeof comp.variable_objetivo === "string" && comp.variable_objetivo.trim()
      ? { requerida: true, tipo: "diebold_mariano", modelo_base: comp.modelo_base, variable_objetivo: comp.variable_objetivo }
      : { requerida: false, tipo: null, modelo_base: null, variable_objetivo: null };

  // Una versión hereda universo, periodo y costos aunque el modelo proponga otros.
  if (base) {
    for (const k of CLAVES_HEREDADAS) if (configBase[k] !== undefined) config[k] = configBase[k];
    if (configBase.parametros?.ejecucion) {
      config.parametros = { ...config.parametros, ejecucion: configBase.parametros.ejecucion };
    }
    config.version_base = { codigo: base.codigo, version: base.version, cambio: base.cambio, codigo_senal: base.codigo_senal };
  }

  const experimento = await crearExperimento({ hypothesisId: hipotesis.id, config, datasetHash: null });
  await actualizarEstadoHipotesis(hipotesis.id, "DESIGNED");

  return { ok: true, experimento, costoUsd: r.costoUsd };
}
