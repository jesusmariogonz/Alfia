/* ============================================================
   AQR (Autonomous Quant Researcher) — capa de datos.
   ------------------------------------------------------------
   Portado de jesus-site (donde vivía en su propio schema `aqr` de
   Neon) hacia el Postgres de Supabase de Alfia, como tablas
   `public.aqr_*` (ver supabase/migrations/0015_aqr_engine_schema.sql).
   Mismo SQL, mismas reglas — solo cambia el conector y el prefijo de
   tabla (antes `aqr.tabla`, ahora `aqr_tabla`).

   Toda fila que venga de un proveedor de cómputo guarda su `proveedor`
   ('mock' | 'modal'): 'mock' significa SIMULADO — una prueba de que la
   tubería funciona, nunca un resultado real — y así lo debe mostrar
   siempre la interfaz. Nunca se inventa un resultado exitoso.
   ============================================================ */

import { PUNTAJE_MINIMO } from "./engine/prefiltro";
import postgres from "postgres";

let _sql = null;

function sql() {
  if (!_sql) {
    const url = process.env.AQR_DATABASE_URL;
    if (!url) {
      throw new Error(
        "Falta AQR_DATABASE_URL en las variables de entorno (connection string de Postgres de Supabase)."
      );
    }
    // prepare: false es obligatorio contra el Transaction pooler de Supabase
    // (PgBouncer en modo transacción, puerto 6543): sin esto, postgres.js usa
    // prepared statements por default, que PgBouncer en ese modo no soporta
    // de forma confiable -- rompe SILENCIOSAMENTE el parseo de columnas
    // jsonb (vuelven como string crudo en vez de objeto ya parseado), en vez
    // de lanzar un error visible. Esto es la causa real detrás de "Config
    // incompleta (falta universo/periodo)" en Modal (experimento 96,
    // AQR-087): payloadExperimento = {...experimento.config, ...} esparcía
    // un string carácter por carácter (índices "0","1","2"...) en vez de los
    // campos reales, porque experimento.config nunca se parseaba de vuelta
    // a objeto.
    _sql = postgres(url, { ssl: "require", prepare: false });
  }
  return _sql;
}

/** El schema ya lo crea supabase/migrations/0015_aqr_engine_schema.sql
 *  — aquí es un no-op, se conserva solo para no tener que tocar cada
 *  llamada de los ~20 archivos del motor que la invocan antes de leer
 *  o escribir. */
export async function ensureAqrSchema() {}

export async function getControlSettings() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`SELECT valor FROM aqr_control_settings WHERE clave = 'config'`;
  return rows[0]?.valor || null;
}

export async function setControlSettings(parcial) {
  await ensureAqrSchema();
  const db = sql();
  const actual = (await getControlSettings()) || {};
  const nuevo = { ...actual, ...parcial };
  await db`
    UPDATE aqr_control_settings
    SET valor = ${db.json(nuevo)}, updated_at = now()
    WHERE clave = 'config'
  `;
  return nuevo;
}

/** Consumo real del mes en curso (LLM + compute), para comparar contra
 *  `presupuesto_mensual_usd`. Nunca estima — suma lo registrado. */
export async function getConsumoMes() {
  await ensureAqrSchema();
  const db = sql();
  const [sesiones, jobs] = await Promise.all([
    db`
      SELECT COALESCE(SUM(costo_llm_usd + costo_compute_usd), 0)::float AS costo
      FROM aqr_research_sessions
      WHERE started_at > date_trunc('month', now())
    `,
    db`
      SELECT COALESCE(SUM(costo_usd), 0)::float AS costo
      FROM aqr_compute_jobs
      WHERE created_at > date_trunc('month', now()) AND session_id IS NULL
    `,
  ]);
  return (sesiones[0]?.costo || 0) + (jobs[0]?.costo || 0);
}

/* ---------- Lecturas para la interfaz (todas de solo lectura, públicas) ---------- */

export async function listResearchSessions(limite = 25) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT id, estado, etapa_actual, disparado_por, costo_llm_usd, costo_compute_usd,
           started_at, finished_at
    FROM aqr_research_sessions ORDER BY started_at DESC LIMIT ${limite}
  `;
}

export async function contarSesionesPorEstado() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`SELECT estado, COUNT(*)::int AS n FROM aqr_research_sessions GROUP BY estado`;
  const c = { EN_CURSO: 0, COMPLETADO: 0, SALTADO_PRESUPUESTO: 0, ERROR: 0 };
  for (const r of rows) c[r.estado] = r.n;
  return c;
}

export async function listHypotheses(limite = 100) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT id, codigo, nombre, descripcion, universo, horizonte, metrica_exito, estado, created_at
    FROM aqr_hypotheses ORDER BY created_at DESC LIMIT ${limite}
  `;
}

export async function contarHipotesisPorEstado() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`SELECT estado, COUNT(*)::int AS n FROM aqr_hypotheses GROUP BY estado`;
  const c = { PROPOSED: 0, DESIGNED: 0, EXPERIMENTAL: 0, VALIDATED: 0, REJECTED: 0, INCONCLUSIVE: 0, MIXED: 0 };
  for (const r of rows) c[r.estado] = r.n;
  return c;
}

export async function listExperimentsConResultados(limite = 50) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT e.id, e.hypothesis_id, h.codigo AS hipotesis_codigo, h.nombre AS hipotesis_nombre,
           e.config, e.estado, e.created_at,
           e.codigo_senal, e.codigo_comparacion, e.desarrollo_ok, e.desarrollo_error,
           COALESCE(
             (SELECT json_agg(b.* ORDER BY b.created_at DESC) FROM aqr_backtest_results b WHERE b.experiment_id = e.id),
             '[]'::json
           ) AS resultados
    FROM aqr_experiments e
    JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
    ORDER BY e.created_at DESC LIMIT ${limite}
  `;
}

export async function listResearchSources(limite = 100) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT id, titulo, url, tipo, licencia, resumen, created_at
    FROM aqr_research_sources WHERE COALESCE(licencia, '') NOT LIKE 'Buzón%'
    ORDER BY created_at DESC LIMIT ${limite}
  `;
}

export async function listResearchDecisions(limite = 50) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT id, session_id, siguiente_paso, razon, dominio, busqueda_especifica, created_at
    FROM aqr_research_decisions ORDER BY created_at DESC LIMIT ${limite}
  `;
}

export async function listComputeJobs(limite = 50) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT id, session_id, tipo, proveedor, estado, duracion_ms, costo_usd, error, created_at
    FROM aqr_compute_jobs ORDER BY created_at DESC LIMIT ${limite}
  `;
}

/** Bitácora combinada (sesiones + decisiones + jobs) para el Research Log,
 *  ordenada cronológicamente — una sola vista auditable de toda la actividad. */
export async function listBitacora(limite = 80) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT * FROM (
      SELECT 'sesion' AS tipo, id, started_at AS cuando,
             ('Sesión #' || id || ' — ' || estado) AS titulo, notas AS detalle
      FROM aqr_research_sessions
      UNION ALL
      SELECT 'decision' AS tipo, id, created_at AS cuando,
             siguiente_paso AS titulo, razon AS detalle
      FROM aqr_research_decisions
      UNION ALL
      SELECT 'job' AS tipo, id, created_at AS cuando,
             (tipo || ' — ' || estado) AS titulo, error AS detalle
      FROM aqr_compute_jobs
    ) t
    ORDER BY cuando DESC LIMIT ${limite}
  `;
}

/* ============================================================
   Escrituras del Research Engine (FASE 3) — cada etapa del ciclo
   DISCOVER→DECIDE llama a una de estas para dejar su registro real.
   ============================================================ */

export async function crearSesion(disparadoPor = "manual") {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_research_sessions (disparado_por, etapa_actual)
    VALUES (${disparadoPor}, 'DISCOVER')
    RETURNING id
  `;
  return rows[0].id;
}

/** Actualiza una sesión en curso. Todos los campos son opcionales — solo
 *  se tocan los que vienen en `campos`; los costos se incrementan
 *  (nunca se sobreescriben), el resto se reemplaza con COALESCE. */
export async function actualizarSesion(id, campos) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    UPDATE aqr_research_sessions SET
      estado = COALESCE(${campos.estado ?? null}, estado),
      etapa_actual = COALESCE(${campos.etapa_actual ?? null}, etapa_actual),
      costo_llm_usd = costo_llm_usd + ${campos.incrementoCostoLlm ?? 0},
      costo_compute_usd = costo_compute_usd + ${campos.incrementoCostoCompute ?? 0},
      notas = COALESCE(${campos.notas ?? null}, notas),
      finished_at = COALESCE(${campos.finished_at ?? null}, finished_at)
    WHERE id = ${id}
  `;
}

export async function registrarFuente({ sessionId, titulo, url, tipo, licencia, resumen }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_research_sources (session_id, titulo, url, tipo, licencia, resumen)
    VALUES (${sessionId}, ${titulo}, ${url}, ${tipo}, ${licencia ?? null}, ${resumen ?? null})
    RETURNING *
  `;
  return rows[0];
}

/** Guarda el veredicto REAL de HYPOTHESIZE sobre una fuente (2026-12-29):
 *  viable=true si generó una hipótesis, false si la rechazó con una razón
 *  concreta (ej. "pide datos de opciones que AQR no tiene"). Llamar SOLO
 *  cuando HYPOTHESIZE de verdad respondió algo interpretable -- un error
 *  de API o de parseo no es un veredicto sobre la fuente, es un fallo
 *  técnico, y la fuente debe quedar disponible para reintentarse (nunca
 *  se llama esta función en ese caso, revisada_en se queda NULL). */
export async function registrarVeredictoFuente(fuenteId, { viable, razon }) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    UPDATE aqr_research_sources
    SET viable = ${viable}, viable_razon = ${razon ?? null}, revisada_en = now()
    WHERE id = ${fuenteId}
  `;
}

/** Fuentes que HYPOTHESIZE revisó y rechazó (viable=false) y que todavía
 *  no se publicaron en el repo abierto -- mismo criterio de "nunca
 *  republicar de más" que listHipotesisSinPublicar(). Una fuente viable
 *  no aparece aquí: ya queda documentada a través de la hipótesis que
 *  generó (ver el join por source_id en obtenerHipotesisParaPublicar). */
export async function listFuentesRechazadasSinPublicar(limite = 20) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT id, titulo
    FROM aqr_research_sources
    WHERE viable = false AND publicada_repo_abierto_at IS NULL
      AND COALESCE(licencia, '') NOT LIKE 'Buzón%'
    ORDER BY id ASC
    LIMIT ${limite}
  `;
}

export async function obtenerFuenteParaPublicar(fuenteId) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT id, titulo, url, tipo, licencia, resumen, viable_razon, created_at
    FROM aqr_research_sources WHERE id = ${fuenteId} AND COALESCE(licencia, '') NOT LIKE 'Buzón%'
  `;
  return rows[0] || null;
}

export async function marcarFuentePublicada(fuenteId) {
  await ensureAqrSchema();
  const db = sql();
  await db`UPDATE aqr_research_sources SET publicada_repo_abierto_at = now() WHERE id = ${fuenteId}`;
}

/** Hipótesis ya resueltas (al menos un backtest_result con clasificación
 *  no nula -- un fallo técnico nunca llegó a ser evidencia) en forma
 *  compacta, para que HYPOTHESIZE y DESIGN eviten proponer o
 *  configurar algo que ya se probó. Un fallo técnico no cuenta: no
 *  dice nada sobre si la idea es buena, así que no tiene sentido
 *  usarlo para descartar una idea nueva. `limite` acota el tamaño del
 *  prompt según crece el laboratorio -- las más recientes primero,
 *  porque son las más probables de volver a aparecer en una fuente
 *  nueva de DISCOVER. */
export async function obtenerResumenHipotesisPasadas(limite = 1000) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT DISTINCT ON (h.id)
      h.codigo, h.nombre, h.descripcion, h.universo, h.horizonte,
      b.clasificacion, b.clasificacion_razon
    FROM aqr_hypotheses h
    JOIN aqr_experiments e ON e.hypothesis_id = h.id
    JOIN aqr_backtest_results b ON b.experiment_id = e.id
    WHERE b.clasificacion IS NOT NULL
    ORDER BY h.id, b.created_at DESC
  `.then((rows) => rows.sort((a, b) => b.codigo.localeCompare(a.codigo)).slice(0, limite));
}

export async function obtenerHipotesisPorId(id) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT id, codigo, nombre, descripcion, fundamento, universo, horizonte,
           metrica_exito, riesgos, estado
    FROM aqr_hypotheses WHERE id = ${id}
  `;
  return rows[0] || null;
}

/** Config del experimento + su backtest_result más reciente -- lo que
 *  necesita reevaluarConPolicy() (lib/aqr/engine/validate.js) para
 *  re-evaluar un resultado ya corrido contra otro perfil, sin tocar su
 *  clasificación original. */
export async function obtenerExperimentoConUltimoResultado(experimentId) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT e.id, e.hypothesis_id, e.config,
           (SELECT row_to_json(b) FROM aqr_backtest_results b
            WHERE b.experiment_id = e.id ORDER BY b.created_at DESC LIMIT 1) AS resultado
    FROM aqr_experiments e WHERE e.id = ${experimentId}
  `;
  return rows[0] || null;
}

export async function obtenerExperimentoCompletoPorId(experimentId) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT id, hypothesis_id, config, codigo_senal, codigo_comparacion, desarrollo_ok, estado
    FROM aqr_experiments WHERE id = ${experimentId}
  `;
  return rows[0] || null;
}

export async function obtenerFuentePorId(id) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`SELECT id, titulo, url, tipo, licencia, resumen FROM aqr_research_sources WHERE id = ${id}`;
  return rows[0] || null;
}

export async function crearHipotesis({ sessionId, sourceId, codigo, nombre, descripcion, fundamento, universo, horizonte, metricaExito, riesgos }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_hypotheses (session_id, source_id, codigo, nombre, descripcion, fundamento, universo, horizonte, metrica_exito, riesgos)
    VALUES (${sessionId}, ${sourceId ?? null}, ${codigo}, ${nombre}, ${descripcion}, ${fundamento ?? null}, ${universo ?? null}, ${horizonte ?? null}, ${metricaExito ?? null}, ${riesgos ?? null})
    RETURNING *
  `;
  return rows[0];
}

/** Todas las hipótesis con lo necesario para decidir si continuar su línea:
 *  su último resultado y si ya usó confirmación fuera de muestra. */
export async function listHipotesisParaVersiones() {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT h.id, h.codigo, h.nombre, h.estado, h.parent_id, h.cambio,
      (SELECT b.metricas FROM aqr_backtest_results b JOIN aqr_experiments e ON e.id = b.experiment_id
        WHERE e.hypothesis_id = h.id AND b.metricas IS NOT NULL ORDER BY b.created_at DESC LIMIT 1) AS metricas,
      EXISTS (SELECT 1 FROM aqr_oos_confirmations o JOIN aqr_experiments e ON e.id = o.experiment_id
        WHERE e.hypothesis_id = h.id AND o.error IS NULL) AS oos
    FROM aqr_hypotheses h
  `;
}

/** Crea la versión hija como una hipótesis PROPOSED más: el ciclo la toma
 *  del backlog. */
export async function crearVersionHipotesis({ sessionId, padreId, codigo, version, cambio, razon }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_hypotheses (session_id, source_id, codigo, nombre, descripcion, fundamento, universo, horizonte,
      metrica_exito, riesgos, parent_id, version, cambio)
    SELECT ${sessionId}::int, source_id, ${codigo}::text, regexp_replace(nombre, ' \\(versión [0-9]+\\)$', '') || ${` (versión ${version})`}::text,
      descripcion || ${`\n\nCambio de esta versión: ${cambio}`}::text, ${razon}::text, universo, horizonte,
      metrica_exito, riesgos, id, ${version}::int, ${cambio}::text
    FROM aqr_hypotheses WHERE id = ${padreId}
    RETURNING *
  `;
  return rows[0];
}

/** Para DESIGN: si la hipótesis es una versión, qué diseño y código continúa. */
export async function obtenerBaseDeVersion(hipotesisId) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT p.codigo, h.version, h.cambio, e.config, e.codigo_senal
    FROM aqr_hypotheses h
    JOIN aqr_hypotheses p ON p.id = h.parent_id
    JOIN aqr_experiments e ON e.hypothesis_id = p.id
    WHERE h.id = ${hipotesisId} AND e.codigo_senal IS NOT NULL
    ORDER BY e.created_at DESC LIMIT 1
  `;
  return rows[0] || null;
}

export async function actualizarEstadoHipotesis(id, estado) {
  await ensureAqrSchema();
  const db = sql();
  await db`UPDATE aqr_hypotheses SET estado = ${estado}, updated_at = now() WHERE id = ${id}`;
}

/** Revierte una hipótesis a DESIGNED y su experimento más reciente a
 *  PENDIENTE, para que el backlog la retome -- uso administrativo
 *  puntual (Control Center) cuando algo la dejó mal clasificada por un
 *  fallo técnico de antes de que correrDevelopExperimentValidate
 *  distinguiera fallo técnico de resultado real. */
/** `regenerarCodigo`: por default (false) el código de señal ya aceptado
 *  se recicla en el próximo intento (correcto cuando el motivo del
 *  reintento es ajeno al código, p.ej. más precisión en el placebo).
 *  Pasar `true` cuando el código mismo tenía un bug real (p.ej. sin
 *  normalizar exposición entre activos) -- borra codigo_senal/
 *  desarrollo_ok para que DEVELOP lo regenere desde cero bajo las
 *  reglas corregidas, en vez de reciclar el código defectuoso. */
export async function reabrirHipotesisParaReintento(id, { regenerarCodigo = false } = {}) {
  await ensureAqrSchema();
  const db = sql();
  await db`UPDATE aqr_hypotheses SET estado = 'DESIGNED', updated_at = now() WHERE id = ${id}`;
  if (regenerarCodigo) {
    await db`
      UPDATE aqr_experiments SET estado = 'PENDIENTE', codigo_senal = NULL, codigo_comparacion = NULL, desarrollo_ok = NULL, desarrollo_error = NULL
      WHERE id = (SELECT id FROM aqr_experiments WHERE hypothesis_id = ${id} ORDER BY created_at DESC LIMIT 1)
    `;
  } else {
    await db`
      UPDATE aqr_experiments SET estado = 'PENDIENTE'
      WHERE id = (SELECT id FROM aqr_experiments WHERE hypothesis_id = ${id} ORDER BY created_at DESC LIMIT 1)
    `;
  }
}

/** FASE 5: hipótesis con veredicto real (REJECTED/MIXED/VALIDATED) que
 *  todavía no se publicaron en el repo abierto -- "veredicto real"
 *  significa que existe al menos un backtest_result con clasificación
 *  no nula para esa hipótesis; una hipótesis solo con fallos técnicos
 *  (nunca llegó a correr de verdad) no cuenta como evidencia, igual que
 *  en el resto de AQR. */
export async function listHipotesisSinPublicar(limite = 20) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT h.id, h.codigo, h.nombre
    FROM aqr_hypotheses h
    WHERE h.publicada_repo_abierto_at IS NULL
      AND EXISTS (
        SELECT 1 FROM aqr_experiments e
        JOIN aqr_backtest_results b ON b.experiment_id = e.id
        WHERE e.hypothesis_id = h.id AND b.clasificacion IS NOT NULL
      )
    ORDER BY h.id ASC
    LIMIT ${limite}
  `;
}

/** Todo lo que necesita el generador de Markdown del repo abierto: la
 *  hipótesis, su(s) experimento(s), config congelada, código fuente
 *  completo (codigo_senal/codigo_comparacion) y el/los backtest_results
 *  reales de cada uno, más las evaluaciones de Policy Engine y, agregado
 *  2026-12-29 a pedido del usuario, el paper/fuente que la originó (si
 *  vino de DISCOVER -- una hipótesis propuesta a mano, como AQR-026,
 *  nunca tiene source_id y `fuente` queda null, cosa que el generador de
 *  Markdown ya maneja omitiendo esa sección). */
export async function obtenerHipotesisParaPublicar(hypothesisId) {
  await ensureAqrSchema();
  const db = sql();
  const hipotesis = (await db`
    SELECT id, codigo, nombre, descripcion, fundamento, universo, horizonte, metrica_exito, riesgos, estado, created_at, source_id
    FROM aqr_hypotheses WHERE id = ${hypothesisId}
  `)[0];
  if (!hipotesis) return null;
  const fuente = hipotesis.source_id
    ? (await db`SELECT id, titulo, url, tipo, licencia, resumen FROM aqr_research_sources WHERE id = ${hipotesis.source_id} AND COALESCE(licencia, '') NOT LIKE 'Buzón%'`)[0] || null
    : null;
  const experimentos = await db`
    SELECT id, config, codigo_senal, codigo_comparacion, estado, created_at
    FROM aqr_experiments WHERE hypothesis_id = ${hypothesisId} ORDER BY created_at ASC
  `;
  const experimentIds = experimentos.map((e) => e.id);
  const resultados = experimentIds.length
    ? await db`
        SELECT experiment_id, metricas, veredicto, clasificacion, clasificacion_razon, proveedor, created_at
        FROM aqr_backtest_results WHERE experiment_id = ANY(${experimentIds}) ORDER BY created_at ASC
      `
    : [];
  const evaluacionesPolicy = experimentIds.length
    ? await db`
        SELECT b.experiment_id, pe.perfil, pe.estado AS clasificacion, pe.explicacion AS razon, pe.created_at
        FROM aqr_policy_evaluations pe
        JOIN aqr_backtest_results b ON b.id = pe.backtest_result_id
        WHERE b.experiment_id = ANY(${experimentIds}) ORDER BY pe.created_at ASC
      `
    : [];
  const confirmacionesOos = experimentIds.length
    ? await db`
        SELECT experiment_id, periodo_desde, periodo_hasta, metricas, veredicto, created_at
        FROM aqr_oos_confirmations WHERE experiment_id = ANY(${experimentIds}) ORDER BY created_at ASC
      `
    : [];
  return { hipotesis, fuente, experimentos, resultados, evaluacionesPolicy, confirmacionesOos };
}

export async function marcarHipotesisPublicada(hypothesisId) {
  await ensureAqrSchema();
  const db = sql();
  await db`UPDATE aqr_hypotheses SET publicada_repo_abierto_at = now() WHERE id = ${hypothesisId}`;
}

export async function crearExperimento({ hypothesisId, config, datasetHash }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_experiments (hypothesis_id, config, dataset_hash)
    VALUES (${hypothesisId}, ${db.json(config)}, ${datasetHash ?? null})
    RETURNING *
  `;
  return rows[0];
}

export async function actualizarEstadoExperimento(id, estado) {
  await ensureAqrSchema();
  const db = sql();
  await db`UPDATE aqr_experiments SET estado = ${estado} WHERE id = ${id}`;
}

/** DEVELOP: guarda el código de señal generado para este experimento
 *  (o el error, si el sandbox lo rechazó) -- nunca se sobreescribe el
 *  código con uno "mejorado" después de ver resultados. */
export async function actualizarCodigoSenal(experimentId, { codigoSenal, codigoComparacion, desarrolloOk, desarrolloError }) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    UPDATE aqr_experiments
    SET codigo_senal = ${codigoSenal ?? null}, codigo_comparacion = ${codigoComparacion ?? null},
        desarrollo_ok = ${desarrolloOk}, desarrollo_error = ${desarrolloError ?? null}
    WHERE id = ${experimentId}
  `;
}

export async function registrarResultado({ experimentId, metricas, veredicto, proveedor, series = null }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_backtest_results (experiment_id, metricas, veredicto, proveedor)
    VALUES (${experimentId}, ${db.json(metricas)}, ${veredicto ?? null}, ${proveedor})
    RETURNING *
  `;
  // Las series son un extra: si no se pueden guardar, el resultado real
  // ya quedó escrito y el ciclo sigue.
  if (series) {
    try {
      await db`
        INSERT INTO aqr_backtest_series (backtest_result_id, series)
        VALUES (${rows[0].id}, ${db.json(series)})
        ON CONFLICT (backtest_result_id) DO NOTHING
      `;
    } catch (err) {
      console.error("AQR: no se guardaron las series del backtest", rows[0].id, err.message || err);
    }
  }
  return rows[0];
}

/** VALIDATE: clasificación final (VALIDATED/REJECTED/INCONCLUSIVE/MIXED)
 *  y la razón, determinista contra los umbrales que DESIGN pre-registró. */
export async function actualizarClasificacionResultado(backtestResultId, { clasificacion, razon }) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    UPDATE aqr_backtest_results
    SET clasificacion = ${clasificacion}, clasificacion_razon = ${razon}
    WHERE id = ${backtestResultId}
  `;
}

/** POLICY ENGINE: guarda una evaluación como fila nueva -- nunca
 *  sobreescribe una evaluación anterior del mismo backtest_result, ni
 *  siquiera contra el mismo perfil (así una re-evaluación con una
 *  policy_version nueva deja ambas versiones auditables, lado a lado). */
export async function registrarEvaluacionPolicy({
  backtestResultId, hypothesisId, perfil, policyVersion, estado,
  parametros, criteriosCumplidos, criteriosIncumplidos, explicacion, recomendacion,
}) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_policy_evaluations (
      backtest_result_id, hypothesis_id, perfil, policy_version, estado,
      parametros, criterios_cumplidos, criterios_incumplidos, explicacion, recomendacion
    )
    VALUES (
      ${backtestResultId}, ${hypothesisId ?? null}, ${perfil}, ${policyVersion}, ${estado},
      ${db.json(parametros)}, ${db.json(criteriosCumplidos)},
      ${db.json(criteriosIncumplidos)}, ${explicacion}, ${recomendacion}
    )
    RETURNING *
  `;
  return rows[0];
}

/** Todas las evaluaciones de Policy Engine de un backtest_result, más
 *  recientes primero -- para re-evaluar un resultado histórico contra un
 *  perfil distinto sin perder las evaluaciones previas (ver blueprint
 *  Policy Engine, punto 5 y 7: nunca se recalcula silenciosamente). */
export async function listEvaluacionesPolicy(backtestResultId) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT * FROM aqr_policy_evaluations
    WHERE backtest_result_id = ${backtestResultId}
    ORDER BY created_at DESC
  `;
}

export async function registrarConfirmacionOos({ experimentId, periodoDesde, periodoHasta, metricas, veredicto, error }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_oos_confirmations (experiment_id, periodo_desde, periodo_hasta, metricas, veredicto, error)
    VALUES (${experimentId}, ${periodoDesde}, ${periodoHasta}, ${metricas ? db.json(metricas) : null}, ${veredicto}, ${error ?? null})
    RETURNING *
  `;
  return rows[0];
}

export async function listConfirmacionesOos(experimentId) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT * FROM aqr_oos_confirmations
    WHERE experiment_id = ${experimentId}
    ORDER BY created_at DESC
  `;
}

/* ---------- Fase 4: Paper trading (cuenta DEMO de eToro, nunca real) ---------- */

export async function obtenerUltimaEvaluacionPolicyDeExperimento(experimentId, perfil) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT pe.* FROM aqr_policy_evaluations pe
    JOIN aqr_backtest_results br ON br.id = pe.backtest_result_id
    WHERE br.experiment_id = ${experimentId} AND pe.perfil = ${perfil}
    ORDER BY pe.created_at DESC LIMIT 1
  `;
  return rows[0] || null;
}

export async function crearPaperDeployment({ experimentId, hypothesisId, capitalAsignadoUsd }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_paper_deployments (experiment_id, hypothesis_id, capital_asignado_usd)
    VALUES (${experimentId}, ${hypothesisId ?? null}, ${capitalAsignadoUsd})
    RETURNING *
  `;
  return rows[0];
}

export async function obtenerPaperDeploymentPorId(id) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`SELECT * FROM aqr_paper_deployments WHERE id = ${id}`;
  return rows[0] || null;
}

export async function listPaperDeployments() {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT pd.*, e.config AS experiment_config, h.codigo AS hipotesis_codigo, h.nombre AS hipotesis_nombre
    FROM aqr_paper_deployments pd
    JOIN aqr_experiments e ON e.id = pd.experiment_id
    LEFT JOIN aqr_hypotheses h ON h.id = pd.hypothesis_id
    ORDER BY pd.created_at DESC
  `;
}

export async function actualizarEstadoPaperDeployment(id, estado) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    UPDATE aqr_paper_deployments
    SET estado = ${estado}, desactivada_at = ${estado === "ACTIVA" ? null : new Date().toISOString()}
    WHERE id = ${id}
  `;
}

export async function registrarSnapshotPesos({ deploymentId, fechaPesos, pesos }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_paper_weight_snapshots (deployment_id, fecha_pesos, pesos)
    VALUES (${deploymentId}, ${fechaPesos}, ${db.json(pesos)})
    RETURNING *
  `;
  return rows[0];
}

export async function listSnapshotsPesos(deploymentId) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT * FROM aqr_paper_weight_snapshots
    WHERE deployment_id = ${deploymentId}
    ORDER BY created_at DESC
  `;
}

/** Las únicas posiciones que AQR considera "suyas" en la cuenta demo
 *  compartida -- EJECUTADA es el único estado que cuenta como posición
 *  real abierta al calcular el siguiente diff de pesos objetivo. */
export async function listPosicionesAbiertas(deploymentId) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT * FROM aqr_paper_positions
    WHERE deployment_id = ${deploymentId} AND estado = 'EJECUTADA'
    ORDER BY symbol
  `;
}

export async function listPaperPositions(deploymentId) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT * FROM aqr_paper_positions
    WHERE deployment_id = ${deploymentId}
    ORDER BY created_at DESC
  `;
}

export async function crearPropuestaPosicion({ deploymentId, snapshotId, symbol, instrumentId, direccion, montoUsd, nota }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_paper_positions (deployment_id, snapshot_id, symbol, instrument_id, direccion, monto_usd, nota)
    VALUES (${deploymentId}, ${snapshotId ?? null}, ${symbol}, ${instrumentId ?? null}, ${direccion}, ${montoUsd ?? null}, ${nota ?? null})
    RETURNING *
  `;
  return rows[0];
}

export async function obtenerPosicionPorId(id) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`SELECT * FROM aqr_paper_positions WHERE id = ${id}`;
  return rows[0] || null;
}

/** Registra lo que de verdad pasó al intentar una propuesta en eToro --
 *  siempre después del hecho, nunca antes. `estado` debe ser uno de
 *  EJECUTADA/RECHAZADA/EXPIRADA (o CERRADA, al cerrar una posición ya
 *  EJECUTADA). */
export async function resolverPosicion(id, { estado, etoroOrderId, etoroPositionId, nota, precioEntrada }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    UPDATE aqr_paper_positions
    SET estado = ${estado}, etoro_order_id = ${etoroOrderId ?? null}, etoro_position_id = ${etoroPositionId ?? null},
        nota = COALESCE(${nota ?? null}, nota), resuelto_at = now(),
        precio_entrada = COALESCE(${precioEntrada ?? null}, precio_entrada)
    WHERE id = ${id}
    RETURNING *
  `;
  return rows[0] || null;
}

/** El freno de portafolio (Fase 4b) mide drawdown desde el máximo
 *  histórico del valor del libro, no desde el capital inicial -- esta es
 *  la única escritura a ese máximo, y solo avanza hacia arriba. */
export async function actualizarPicoDeployment(id, valorUsd) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    UPDATE aqr_paper_deployments
    SET pico_valor_usd = GREATEST(COALESCE(pico_valor_usd, 0), ${valorUsd})
    WHERE id = ${id}
    RETURNING pico_valor_usd
  `;
  return rows[0]?.pico_valor_usd ?? null;
}

export async function registrarDecision({ sessionId, siguientePaso, razon, dominio = null, busquedaEspecifica = null }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_research_decisions (session_id, siguiente_paso, razon, dominio, busqueda_especifica)
    VALUES (${sessionId}, ${siguientePaso}, ${razon}, ${dominio}, ${busquedaEspecifica})
    RETURNING *
  `;
  return rows[0];
}

export async function registrarAprendizaje({ sessionId, hypothesisId, tipo, contenido }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_learning_records (session_id, hypothesis_id, tipo, contenido)
    VALUES (${sessionId}, ${hypothesisId ?? null}, ${tipo}, ${contenido})
    RETURNING *
  `;
  return rows[0];
}

export async function crearJobComputo({ sessionId, tipo, proveedor }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_compute_jobs (session_id, tipo, proveedor, estado)
    VALUES (${sessionId}, ${tipo}, ${proveedor}, 'CORRIENDO')
    RETURNING *
  `;
  return rows[0];
}

export async function cerrarJobComputo(id, { estado, duracionMs, costoUsd, error }) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    UPDATE aqr_compute_jobs
    SET estado = ${estado}, duracion_ms = ${duracionMs ?? null}, costo_usd = ${costoUsd ?? 0}, error = ${error ?? null}
    WHERE id = ${id}
  `;
}

/** Cierra un job solo si sigue CORRIENDO. false = otro proceso ya lo tomó,
 *  así su resultado no se registra dos veces. */
export async function reclamarJobTerminado(id, { estado, costoUsd, error }) {
  const db = sql();
  const filas = await db`
    UPDATE aqr_compute_jobs
    SET estado = ${estado}, costo_usd = ${costoUsd ?? 0}, error = ${error ?? null}
    WHERE id = ${id} AND estado = 'CORRIENDO'
    RETURNING id
  `;
  return filas.length > 0;
}

/** Guarda el jobId que el proveedor (Modal) devolvió al enviar el job,
 *  junto con el experimento al que pertenece -- se llama justo después de
 *  submitJob(), antes de sondear. Sin esto, un job que siga corriendo más
 *  allá de la ventana de sondeo de correrCiclo() (90s) queda sin forma de
 *  volver a consultarse si falla después (ver reconciliarJobsHuerfanos en
 *  ciclo.js). */
export async function registrarJobEnviado(id, { experimentId, jobIdProveedor }) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    UPDATE aqr_compute_jobs
    SET experiment_id = ${experimentId}, job_id_proveedor = ${jobIdProveedor}
    WHERE id = ${id}
  `;
}

/** Jobs reales (nunca 'mock') que quedaron marcados CORRIENDO con un
 *  jobId de proveedor conocido -- candidatos a estar huérfanos porque su
 *  hipótesis quedó en EXPERIMENTAL sin que ningún ciclo haya vuelto a
 *  consultar su estado real. reconciliarJobsHuerfanos() los resuelve al
 *  empezar cada ciclo nuevo. */
export async function obtenerJobsComputoHuerfanos(sessionId = null) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT cj.id AS job_interno_id, cj.job_id_proveedor, cj.experiment_id, cj.session_id,
           e.hypothesis_id, h.codigo AS hipotesis_codigo, h.estado AS hipotesis_estado
    FROM aqr_compute_jobs cj
    JOIN aqr_experiments e ON e.id = cj.experiment_id
    JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
    WHERE cj.estado = 'CORRIENDO' AND cj.proveedor != 'mock' AND cj.job_id_proveedor IS NOT NULL
      AND (${sessionId}::int IS NULL OR cj.session_id = ${sessionId}::int)
    ORDER BY cj.created_at ASC
  `;
}

/* ---------- Lecturas adicionales: Knowledge Base y Learning Engine ---------- */

export async function listLearningRecords(limite = 50) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT l.id, l.tipo, l.contenido, l.created_at, h.codigo AS hipotesis_codigo
    FROM aqr_learning_records l
    LEFT JOIN aqr_hypotheses h ON h.id = l.hypothesis_id
    ORDER BY l.created_at DESC LIMIT ${limite}
  `;
}

export async function listModelVersions(limite = 50) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT id, parent_version_id, nombre, arquitectura, hiperparametros, metricas_oos, estado, proveedor, created_at
    FROM aqr_model_versions ORDER BY created_at DESC LIMIT ${limite}
  `;
}

export async function listTrainingRuns(limite = 50) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT id, model_version_id, estado, proveedor, duracion_ms, costo_usd, error, created_at
    FROM aqr_training_runs ORDER BY created_at DESC LIMIT ${limite}
  `;
}

/* ---------- Escritura: Learning Engine (ver lib/aqr/engine/learning.js) ---------- */

export async function crearDataset({ nombre, descripcion, hash, nFilas, ventanaInicio, ventanaFin }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_datasets (nombre, descripcion, hash, n_filas, ventana_inicio, ventana_fin)
    VALUES (${nombre}, ${descripcion ?? null}, ${hash ?? null}, ${nFilas ?? null}, ${ventanaInicio ?? null}, ${ventanaFin ?? null})
    RETURNING *
  `;
  return rows[0];
}

export async function obtenerUltimoDataset() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT id, n_filas, created_at FROM aqr_datasets ORDER BY created_at DESC LIMIT 1
  `;
  return rows[0] || null;
}

export async function crearTrainingRun({ datasetId, ventanaTrainInicio, ventanaTrainFin, ventanaValInicio, ventanaValFin, proveedor }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_training_runs
      (dataset_id, ventana_train_inicio, ventana_train_fin, ventana_val_inicio, ventana_val_fin, estado, proveedor)
    VALUES (${datasetId ?? null}, ${ventanaTrainInicio ?? null}, ${ventanaTrainFin ?? null}, ${ventanaValInicio ?? null}, ${ventanaValFin ?? null}, 'CORRIENDO', ${proveedor})
    RETURNING *
  `;
  return rows[0];
}

export async function cerrarTrainingRun(id, { estado, modelVersionId, duracionMs, costoUsd, error }) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    UPDATE aqr_training_runs SET
      estado = ${estado},
      model_version_id = COALESCE(${modelVersionId ?? null}, model_version_id),
      duracion_ms = COALESCE(${duracionMs ?? null}, duracion_ms),
      costo_usd = costo_usd + ${costoUsd ?? 0},
      error = ${error ?? null}
    WHERE id = ${id}
  `;
}

export async function crearModelVersion({ parentVersionId, nombre, arquitectura, datasetId, hiperparametros, metricasOos, estado, proveedor, modeloTexto, columnasModelo }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_model_versions
      (parent_version_id, nombre, arquitectura, dataset_id, hiperparametros, metricas_oos, estado, proveedor, modelo_texto, columnas_modelo)
    VALUES (${parentVersionId ?? null}, ${nombre}, ${arquitectura}, ${datasetId ?? null}, ${db.json(hiperparametros ?? {})}, ${db.json(metricasOos ?? {})}, ${estado ?? "CANDIDATO"}, ${proveedor}, ${modeloTexto ?? null}, ${columnasModelo ? db.json(columnasModelo) : null})
    RETURNING *
  `;
  return rows[0];
}

export async function obtenerModelVersionMasReciente() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT id, nombre, estado FROM aqr_model_versions ORDER BY created_at DESC LIMIT 1
  `;
  return rows[0] || null;
}

/** El CANDIDATO más reciente que de verdad tiene un modelo utilizable
 *  para predecir (modelo_texto no nulo) -- usado por el triage de DESIGN
 *  (ver lib/aqr/engine/predecirModelo.js). Puede devolver null si nunca
 *  hubo uno (todavía no hay CANDIDATO que supere baseline) o si el único
 *  CANDIDATO existente es de antes de que se empezara a guardar el
 *  modelo en sí (2026-12-30) -- en ningún caso se inventa un modelo. */
export async function obtenerModelVersionUsablePredecir() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT id, nombre, estado, modelo_texto, columnas_modelo, metricas_oos, created_at
    FROM aqr_model_versions
    WHERE modelo_texto IS NOT NULL AND estado IN ('SOMBRA', 'ACTIVO') AND arquitectura = 'logistica-l2'
    ORDER BY created_at DESC LIMIT 1
  `;
  return rows[0] || null;
}

export async function registrarPrediccionModelo({ experimentId, modelVersionId, probabilidad, features }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_model_predictions (experiment_id, model_version_id, probabilidad, features)
    VALUES (${experimentId}, ${modelVersionId ?? null}, ${probabilidad}, ${db.json(features ?? {})})
    RETURNING *
  `;
  return rows[0];
}

/** Hipótesis con evidencia suficiente (al menos un resultado real, no
 *  simulado) para entrar al Learning Engine — ver lib/aqr/engine/learning.js.
 *  Vacía mientras no exista ningún resultado con proveedor != 'mock'. */
export async function contarExperimentosReales() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`SELECT COUNT(*)::int AS n FROM aqr_backtest_results WHERE proveedor != 'mock'`;
  return rows[0]?.n || 0;
}

export async function listResearchSourceUrls() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`SELECT url FROM aqr_research_sources WHERE url IS NOT NULL`;
  return new Set(rows.map((r) => r.url));
}

/** La hipótesis DESIGNED más antigua que todavía no corrió su backtest
 *  -- backlog real: antes de DEVELOP/VALIDATE, cada ciclo generaba una
 *  hipótesis NUEVA en vez de retomar una ya diseñada, así que se
 *  acumulaban sin nunca pasar por EXPERIMENT. El ciclo debe vaciar este
 *  backlog antes de generar una hipótesis más. */
export async function obtenerHipotesisDesignedPendiente() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT h.id AS h_id, h.codigo, h.nombre, h.descripcion, h.fundamento, h.universo, h.horizonte,
           h.metrica_exito, h.riesgos, h.estado AS h_estado,
           e.id AS e_id, e.config, e.estado AS e_estado, e.codigo_senal, e.desarrollo_ok
    FROM aqr_hypotheses h
    JOIN LATERAL (
      SELECT * FROM aqr_experiments e WHERE e.hypothesis_id = h.id ORDER BY e.created_at DESC LIMIT 1
    ) e ON true
    WHERE h.estado = 'DESIGNED'
    ORDER BY e.intentos_develop_fallidos ASC, h.created_at ASC
    LIMIT 1
  `;
  if (!rows[0]) return null;
  const r = rows[0];
  return {
    hipotesis: {
      id: r.h_id, codigo: r.codigo, nombre: r.nombre, descripcion: r.descripcion,
      fundamento: r.fundamento, universo: r.universo, horizonte: r.horizonte,
      metrica_exito: r.metrica_exito, riesgos: r.riesgos, estado: r.h_estado,
    },
    experimento: {
      id: r.e_id, hypothesis_id: r.h_id, config: r.config, estado: r.e_estado,
      codigo_senal: r.codigo_senal, desarrollo_ok: r.desarrollo_ok,
    },
  };
}

/** Misma forma que `obtenerHipotesisDesignedPendiente()`, pero para una
 *  hipótesis DESIGNED específica por código (ej. "AQR-020") en vez de la
 *  que el backlog elegiría por su cuenta -- para cuando el usuario pide
 *  explícitamente forzar una hipótesis puntual, saltando el orden normal
 *  (ej. para reintentar una que el backlog acaba de deprorizar). */
export async function obtenerHipotesisDesignedPorCodigo(codigo) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT h.id AS h_id, h.codigo, h.nombre, h.descripcion, h.fundamento, h.universo, h.horizonte,
           h.metrica_exito, h.riesgos, h.estado AS h_estado,
           e.id AS e_id, e.config, e.estado AS e_estado, e.codigo_senal, e.desarrollo_ok
    FROM aqr_hypotheses h
    JOIN LATERAL (
      SELECT * FROM aqr_experiments e WHERE e.hypothesis_id = h.id ORDER BY e.created_at DESC LIMIT 1
    ) e ON true
    WHERE h.estado = 'DESIGNED' AND h.codigo = ${codigo}
    LIMIT 1
  `;
  if (!rows[0]) return null;
  const r = rows[0];
  return {
    hipotesis: {
      id: r.h_id, codigo: r.codigo, nombre: r.nombre, descripcion: r.descripcion,
      fundamento: r.fundamento, universo: r.universo, horizonte: r.horizonte,
      metrica_exito: r.metrica_exito, riesgos: r.riesgos, estado: r.h_estado,
    },
    experimento: {
      id: r.e_id, hypothesis_id: r.h_id, config: r.config, estado: r.e_estado,
      codigo_senal: r.codigo_senal, desarrollo_ok: r.desarrollo_ok,
    },
  };
}

/** Suma un intento técnico fallido de DEVELOP/EXPERIMENT a este
 *  experimento -- ver el comentario de la columna en ensureAqrSchema.
 *  Solo se llama ante un fallo técnico real (timeout, sandbox que
 *  rechaza el código, job de cómputo en ERROR), nunca ante un corte
 *  limpio por falta de tiempo en el ciclo (eso no es evidencia de que
 *  la hipótesis sea difícil, solo de que no hubo chance de intentarla). */
export async function registrarIntentoFallidoDevelop(experimentId) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    UPDATE aqr_experiments SET intentos_develop_fallidos = intentos_develop_fallidos + 1
    WHERE id = ${experimentId}
    RETURNING intentos_develop_fallidos
  `;
  return rows[0]?.intentos_develop_fallidos ?? null;
}

/** Barre sesiones EN_CURSO abandonadas. Cuando el ciclo completo supera
 *  el maxDuration de la función de Vercel (ver LIMITE_TRABAJO_MS en
 *  ciclo.js), la plataforma mata el proceso en seco -- no corre ningún
 *  catch/finally de JS, así que la sesión se queda EN_CURSO para
 *  siempre y nada vuelve a tocarla (visto en vivo el 2026-12-28,
 *  sesiones #108 y #109). Cualquier EN_CURSO más vieja que el propio
 *  límite de la función, con margen, es sin excepción una de estas --
 *  no hay ciclo real que siga vivo tanto tiempo. Se corre al principio
 *  de cada ciclo nuevo, antes de crear su propia sesión. */
export async function limpiarSesionesAbandonadas() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    UPDATE aqr_research_sessions
    SET estado = 'ERROR',
        notas = 'Abandonada: la función de Vercel llegó a su límite de tiempo (maxDuration) antes de que el ciclo pudiera dejar un registro limpio de cómo terminó.',
        finished_at = now()
    WHERE estado = 'EN_CURSO' AND started_at < now() - interval '6 minutes'
    RETURNING id
  `;
  return rows.map((r) => r.id);
}

/** Misma lógica de backlog que `obtenerHipotesisDesignedPendiente()`,
 *  una etapa antes: una hipótesis que HYPOTHESIZE ya marcó PROPOSED
 *  (viable) pero que nunca llegó a DESIGN -- p.ej. porque el límite de
 *  experimentos/mes ya estaba agotado ese ciclo, o la llamada a DESIGN
 *  falló (error del LLM, JSON inválido). Sin esto, esas hipótesis se
 *  quedan en PROPOSED para siempre: nada más las vuelve a tocar. */
export async function obtenerHipotesisProposedPendiente() {
  await ensureAqrSchema();
  const db = sql();
  // La de mayor Discovery Score primero; sin puntaje, la más vieja.
  const rows = (await hayFichas())
    ? await db`
        SELECT h.id AS h_id, h.codigo, h.nombre, h.descripcion, h.fundamento, h.universo, h.horizonte,
               h.metrica_exito, h.riesgos, h.estado AS h_estado
        FROM aqr_hypotheses h LEFT JOIN aqr_hypothesis_cards c ON c.hypothesis_id = h.id
        WHERE h.estado = 'PROPOSED'
        ORDER BY (c.ficha ->> 'puntaje')::numeric DESC NULLS LAST, h.created_at ASC
        LIMIT 1
      `
    : await db`
        SELECT id AS h_id, codigo, nombre, descripcion, fundamento, universo, horizonte,
               metrica_exito, riesgos, estado AS h_estado
        FROM aqr_hypotheses
        WHERE estado = 'PROPOSED'
        ORDER BY created_at ASC
        LIMIT 1
      `;
  if (!rows[0]) return null;
  const r = rows[0];
  return {
    id: r.h_id, codigo: r.codigo, nombre: r.nombre, descripcion: r.descripcion,
    fundamento: r.fundamento, universo: r.universo, horizonte: r.horizonte,
    metrica_exito: r.metrica_exito, riesgos: r.riesgos, estado: r.h_estado,
  };
}

/** Mismo principio que obtenerHipotesisDesignedPorCodigo, pero para una
 *  hipótesis que todavía no llegó a DESIGN -- forzar por código una recién
 *  propuesta manualmente (ej. para probar un universo nuevo), en vez de
 *  esperar a que el backlog normal la alcance (que la pospone detrás de
 *  cualquier DESIGNED pendiente con menos intentos fallidos). */
export async function obtenerHipotesisProposedPorCodigo(codigo) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT id AS h_id, codigo, nombre, descripcion, fundamento, universo, horizonte,
           metrica_exito, riesgos, estado AS h_estado
    FROM aqr_hypotheses
    WHERE estado = 'PROPOSED' AND codigo = ${codigo}
    LIMIT 1
  `;
  if (!rows[0]) return null;
  const r = rows[0];
  return {
    id: r.h_id, codigo: r.codigo, nombre: r.nombre, descripcion: r.descripcion,
    fundamento: r.fundamento, universo: r.universo, horizonte: r.horizonte,
    metrica_exito: r.metrica_exito, riesgos: r.riesgos, estado: r.h_estado,
  };
}

/** Cuántas hipótesis ya llegaron a correr un experimento real (en curso
 *  o resuelto) -- es el N de pruebas múltiples para el Deflated Sharpe
 *  Ratio de VALIDATE. Cuenta esta corrida también si se le pasa su id
 *  (para incluirla a ella misma, no solo a las anteriores). */
export async function contarPruebasParaDsr() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT COUNT(*)::int AS n FROM aqr_hypotheses
    WHERE estado IN ('EXPERIMENTAL', 'VALIDATED', 'REJECTED', 'INCONCLUSIVE', 'MIXED')
  `;
  return rows[0]?.n || 0;
}

/** Experimentos creados este mes (para `limite_experimentos_mes`). */
export async function contarExperimentosDelMes() {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT COUNT(*)::int AS n FROM aqr_experiments WHERE created_at > date_trunc('month', now())
  `;
  return rows[0]?.n || 0;
}

/* ---------- Memoria estadística (ver lib/aqr/engine/memoria.js) ---------- */

/** Todas las corridas reales con su hipótesis y configuración. Solo lectura. */
export async function listFilasMemoria() {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT h.id AS hipotesis_id, h.codigo, h.nombre, h.descripcion, h.fundamento, h.estado,
           e.id AS experiment_id, e.config,
           b.id AS resultado_id, b.metricas, b.veredicto, b.clasificacion, b.created_at
    FROM aqr_backtest_results b
    JOIN aqr_experiments e ON e.id = b.experiment_id
    JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
    WHERE b.proveedor != 'mock'
    ORDER BY b.created_at ASC
  `;
}

export async function crearIntento({ experimentId, hypothesisId, familia, variablesPrevias, huellaConfig, huellaCodigo, policyVersion, tipoFalla = null, detalle = null }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_intentos
      (experiment_id, hypothesis_id, familia, variables_previas, huella_config, huella_codigo, policy_version, tipo_falla, detalle, resuelto_at)
    VALUES (${experimentId}, ${hypothesisId}, ${familia}, ${db.json(variablesPrevias)}, ${huellaConfig},
            ${huellaCodigo}, ${policyVersion}, ${tipoFalla}, ${detalle}, ${tipoFalla ? new Date().toISOString() : null})
    RETURNING id
  `;
  return rows[0].id;
}

/** Cierra el intento abierto más reciente de un experimento. */
export async function cerrarIntentoAbierto({ experimentId, resultadoId = null, tipoFalla = null, detalle = null }) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    UPDATE aqr_intentos
    SET backtest_result_id = ${resultadoId}, tipo_falla = ${tipoFalla}, detalle = ${detalle}, resuelto_at = now()
    WHERE id = (
      SELECT id FROM aqr_intentos
      WHERE experiment_id = ${experimentId} AND resuelto_at IS NULL
      ORDER BY created_at DESC LIMIT 1
    )
  `;
}

/** Fuentes que DISCOVER registró y HYPOTHESIZE nunca llegó a evaluar. Las
 *  anteriores a la columna `revisada_en` tienen NULL aunque sí se hayan
 *  revisado, así que además se excluyen las que ya generaron hipótesis o
 *  dejaron un descarte en la bitácora. */
export async function listFuentesPendientes(limite = 40) {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT s.id, s.titulo, s.url, s.tipo, s.licencia, s.resumen, s.puntaje, s.familia
    FROM aqr_research_sources s
    WHERE s.revisada_en IS NULL
      AND (s.puntaje IS NULL OR s.puntaje >= ${PUNTAJE_MINIMO})
      AND NOT EXISTS (SELECT 1 FROM aqr_hypotheses h WHERE h.source_id = s.id)
      AND NOT EXISTS (
        SELECT 1 FROM aqr_learning_records l
        WHERE starts_with(l.contenido, 'Fuente "' || s.titulo || '" no derivó')
      )
    ORDER BY s.puntaje DESC NULLS FIRST, s.created_at DESC
    LIMIT ${limite}
  `;
}

export async function guardarPuntajesFuentes(puntajes) {
  await ensureAqrSchema();
  const db = sql();
  for (const p of puntajes) {
    await db`UPDATE aqr_research_sources SET puntaje = ${p.puntaje}, familia = ${p.familia} WHERE id = ${p.id}`;
  }
}

/** Temas de las últimas hipótesis, para no seguir sacando del mismo. */
export async function listFamiliasRecientes(limite = 5) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    SELECT s.familia FROM aqr_hypotheses h LEFT JOIN aqr_research_sources s ON s.id = h.source_id
    ORDER BY h.id DESC LIMIT ${limite}
  `;
  return rows.map((r) => r.familia).filter(Boolean);
}

/* ---------- Observación (sin órdenes) ---------- */

/** Aprobaron con datos no vistos (ganar y placebo <= 0.10, más estricto que
 *  SE_SOSTIENE solo) y todavía no están en observación. */
export async function listCandidatasObservacion() {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT e.id AS experiment_id, h.id AS hypothesis_id, h.codigo, h.nombre, c.metricas
    FROM (
      -- Solo cuenta la confirmación más reciente: una anterior puede ser de un
      -- código que después se corrigió.
      SELECT DISTINCT ON (experiment_id) * FROM aqr_oos_confirmations ORDER BY experiment_id, created_at DESC, id DESC
    ) c
    JOIN aqr_experiments e ON e.id = c.experiment_id
    JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
    WHERE c.veredicto = 'SE_SOSTIENE'
      AND (c.metricas->>'placebo_p_valor')::float <= 0.10
      AND (c.metricas->>'sharpe_sin_ajustar')::float > 0
      AND NOT EXISTS (SELECT 1 FROM aqr_observaciones o WHERE o.experiment_id = e.id)
    ORDER BY e.id
  `;
}

export async function crearObservacion({ experimentId, sessionId, motivo, inicio }) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    INSERT INTO aqr_observaciones (experiment_id, session_id, motivo, inicio)
    VALUES (${experimentId}, ${sessionId ?? null}, ${motivo}, ${inicio})
    ON CONFLICT (experiment_id) DO NOTHING
    RETURNING *
  `;
  return rows[0] || null;
}

export async function listObservaciones() {
  await ensureAqrSchema();
  const db = sql();
  return db`
    SELECT o.*, h.codigo, h.nombre, h.id AS hypothesis_id,
      (SELECT count(*)::int FROM aqr_observacion_pesos p WHERE p.observacion_id = o.id) AS dias_anotados,
      (SELECT max(fecha) FROM aqr_observacion_pesos p WHERE p.observacion_id = o.id) AS ultima_fecha,
      (SELECT pesos FROM aqr_observacion_pesos p WHERE p.observacion_id = o.id ORDER BY fecha DESC LIMIT 1) AS ultimos_pesos
    FROM aqr_observaciones o
    JOIN aqr_experiments e ON e.id = o.experiment_id
    JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
    ORDER BY o.id
  `;
}

export async function registrarPesosObservacion({ observacionId, fecha, pesos }) {
  await ensureAqrSchema();
  const db = sql();
  await db`
    INSERT INTO aqr_observacion_pesos (observacion_id, fecha, pesos)
    VALUES (${observacionId}, ${fecha}, ${db.json(pesos)})
    ON CONFLICT (observacion_id, fecha) DO NOTHING
  `;
}

export async function cerrarObservacion(id) {
  await ensureAqrSchema();
  const db = sql();
  await db`UPDATE aqr_observaciones SET estado = 'CONFIRMADA' WHERE id = ${id}`;
}

export async function anularObservacion(id) {
  await ensureAqrSchema();
  const db = sql();
  const rows = await db`
    UPDATE aqr_observaciones o SET estado = 'ANULADA' FROM aqr_experiments e
    WHERE o.id = ${id} AND e.id = o.experiment_id AND o.estado = 'ACTIVA'
    RETURNING o.id, e.hypothesis_id
  `;
  return rows[0] || null;
}

/* ============================================================
   Read-only queries for the AQR web interface (src/app/research).
   Nothing here writes, and the engine does not use them.
   ============================================================ */

export async function listHipotesisUI() {
  const db = sql();
  return db`
    SELECT id, codigo, nombre, descripcion, fundamento, universo, horizonte, metrica_exito, riesgos,
           estado, created_at, updated_at, source_id, parent_id, version, cambio
    FROM aqr_hypotheses ORDER BY created_at DESC, id DESC
  `;
}

export async function listExperimentosUI() {
  const db = sql();
  return db`
    SELECT id, hypothesis_id, config, estado, created_at, desarrollo_ok, intentos_develop_fallidos
    FROM aqr_experiments ORDER BY created_at DESC, id DESC
  `;
}

export async function listResultadosUI() {
  const db = sql();
  return db`
    SELECT b.id, b.experiment_id, b.metricas, b.veredicto, b.clasificacion, b.clasificacion_razon,
           b.proveedor, b.created_at,
           EXISTS (SELECT 1 FROM aqr_backtest_series s WHERE s.backtest_result_id = b.id) AS tiene_series
    FROM aqr_backtest_results b ORDER BY b.created_at DESC, b.id DESC
  `;
}

export async function listEvaluacionesPolicyUI() {
  const db = sql();
  return db`
    SELECT id, backtest_result_id, hypothesis_id, perfil, policy_version, estado, parametros,
           explicacion, recomendacion, created_at
    FROM aqr_policy_evaluations ORDER BY created_at DESC, id DESC
  `;
}

export async function listSeriesBacktest(resultadoIds) {
  if (!resultadoIds.length) return [];
  const db = sql();
  return db`SELECT backtest_result_id, series FROM aqr_backtest_series WHERE backtest_result_id IN ${db(resultadoIds)}`;
}

/** The most recent research cycle and the step it recorded last. A session
 *  still open after 6 minutes was cut off (same rule as
 *  limpiarSesionesAbandonadas). Read only. */
export async function obtenerUltimaSesion() {
  const db = sql();
  const rows = await db`
    SELECT id, estado, etapa_actual, notas, started_at, finished_at,
           (estado = 'EN_CURSO' AND started_at < now() - interval '6 minutes') AS abandonada
    FROM aqr_research_sessions ORDER BY id DESC LIMIT 1
  `;
  return rows[0] || null;
}

/** What one cycle produced: its backtest, that backtest's evaluation and the
 *  DECIDE entry. Read only. The backtest is found through the session's compute
 *  job, because a slow one is recorded after the cycle has already ended. */
export async function obtenerResumenSesion(sessionId) {
  const db = sql();
  const [job] = await db`
    SELECT experiment_id, estado, created_at FROM aqr_compute_jobs
    WHERE session_id = ${sessionId} AND tipo = 'backtest' AND experiment_id IS NOT NULL
    ORDER BY id DESC LIMIT 1
  `;
  // Mock jobs carry no experiment; only their results are matched by time.
  const [corrida] = !job
    ? await db`
        SELECT b.id, b.metricas, h.codigo, h.nombre, h.estado, h.universo, e.config
        FROM aqr_backtest_results b
        JOIN aqr_experiments e ON e.id = b.experiment_id
        JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
        JOIN aqr_research_sessions s ON s.id = ${sessionId}
        WHERE b.proveedor = 'mock' AND b.created_at >= s.started_at AND b.created_at <= COALESCE(s.finished_at, now())
        ORDER BY b.created_at DESC, b.id DESC LIMIT 1
      `
    : job.estado === "ERROR"
      ? []
      : await db`
          SELECT b.id, b.metricas, h.codigo, h.nombre, h.estado, h.universo, e.config
          FROM aqr_backtest_results b
          JOIN aqr_experiments e ON e.id = b.experiment_id
          JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
          JOIN aqr_compute_jobs j ON j.experiment_id = b.experiment_id AND b.created_at >= j.created_at
          WHERE j.session_id = ${sessionId} AND j.experiment_id = ${job.experiment_id}
          ORDER BY b.created_at ASC, b.id ASC LIMIT 1
        `;
  const computoPendiente = Boolean(job && job.estado !== "ERROR" && !corrida);
  // Without a backtest, the session's notes say which hypothesis it worked on.
  const [anotada] = corrida
    ? []
    : job
      ? await db`
          SELECT h.codigo, h.nombre, h.estado, h.universo
          FROM aqr_experiments e JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
          WHERE e.id = ${job.experiment_id}
        `
      : await db`
          SELECT h.codigo, h.nombre, h.estado, h.universo
          FROM aqr_learning_records l JOIN aqr_hypotheses h ON h.id = l.hypothesis_id
          WHERE l.session_id = ${sessionId} ORDER BY l.id DESC LIMIT 1
        `;
  const [evaluacion] = corrida
    ? await db`SELECT estado, perfil, parametros FROM aqr_policy_evaluations
               WHERE backtest_result_id = ${corrida.id} ORDER BY created_at DESC, id DESC LIMIT 1`
    : [];
  const [fallo] = await db`
    SELECT error FROM aqr_compute_jobs WHERE session_id = ${sessionId} AND estado = 'ERROR' ORDER BY id DESC LIMIT 1
  `;
  const [decision] = await db`
    SELECT siguiente_paso, razon FROM aqr_research_decisions WHERE session_id = ${sessionId} ORDER BY id DESC LIMIT 1
  `;
  return { computoPendiente, corrida: corrida || null, anotada: anotada || null, evaluacion: evaluacion || null, errorComputo: fallo?.error || null, decision: decision || null };
}

/** Each VALIDATED hypothesis with its latest real backtest, for the
 *  re-evaluation under the current policy (engine/reevaluarValidadas.js). */
export async function listValidadasConResultado() {
  const db = sql();
  return db`
    SELECT h.id AS hipotesis_id, h.codigo, h.nombre, u.resultado_id, u.metricas, u.config
    FROM aqr_hypotheses h
    JOIN LATERAL (
      SELECT b.id AS resultado_id, b.metricas, e.config
      FROM aqr_backtest_results b JOIN aqr_experiments e ON e.id = b.experiment_id
      WHERE e.hypothesis_id = h.id AND b.proveedor != 'mock' AND b.metricas IS NOT NULL
      ORDER BY b.created_at DESC, b.id DESC LIMIT 1
    ) u ON true
    WHERE h.estado = 'VALIDATED'
    ORDER BY h.codigo
  `;
}

/** Everything extra the detail page of one hypothesis needs. */
export async function obtenerDetalleUI(hipotesisId, sourceId) {
  const db = sql();
  const [codigos, intentos, notas, trabajos, confirmaciones, fuente] = await Promise.all([
    db`
      SELECT id, codigo_senal, codigo_comparacion, desarrollo_ok, desarrollo_error, dataset_hash
      FROM aqr_experiments WHERE hypothesis_id = ${hipotesisId}
    `,
    db`
      SELECT id, experiment_id, tipo_falla, detalle, created_at, resuelto_at
      FROM aqr_intentos WHERE hypothesis_id = ${hipotesisId} ORDER BY created_at DESC LIMIT 50
    `,
    db`
      SELECT id, tipo, contenido, created_at
      FROM aqr_learning_records WHERE hypothesis_id = ${hipotesisId} ORDER BY created_at DESC LIMIT 50
    `,
    db`
      SELECT j.id, j.experiment_id, j.tipo, j.proveedor, j.estado, j.duracion_ms, j.costo_usd, j.error, j.created_at
      FROM aqr_compute_jobs j JOIN aqr_experiments e ON e.id = j.experiment_id
      WHERE e.hypothesis_id = ${hipotesisId} ORDER BY j.created_at DESC LIMIT 50
    `,
    db`
      SELECT o.id, o.experiment_id, o.periodo_desde, o.periodo_hasta, o.veredicto, o.error, o.created_at
      FROM aqr_oos_confirmations o JOIN aqr_experiments e ON e.id = o.experiment_id
      WHERE e.hypothesis_id = ${hipotesisId} ORDER BY o.created_at DESC
    `,
    sourceId
      ? db`SELECT id, titulo, url, tipo, licencia FROM aqr_research_sources WHERE id = ${sourceId} AND COALESCE(licencia, '') NOT LIKE 'Buzón%'`
      : Promise.resolve([]),
  ]);
  return { codigos, intentos, notas, trabajos, confirmaciones, fuente: fuente[0] || null };
}

/* ---------- Fichas de evidencia, Discovery Score y lecturas de la v2 ---------- */

async function hayFichas() {
  const db = sql();
  const [fila] = await db`SELECT to_regclass('public.aqr_hypothesis_cards') IS NOT NULL AS hay`;
  return Boolean(fila?.hay);
}

/** La tabla se crea la primera vez que hace falta escribir en ella (misma
 *  definición que supabase/migrations/0022). Sin lectura pública. */
async function asegurarFichas() {
  if (await hayFichas()) return;
  const db = sql();
  await db`
    CREATE TABLE IF NOT EXISTS public.aqr_hypothesis_cards (
      hypothesis_id integer PRIMARY KEY REFERENCES public.aqr_hypotheses(id) ON DELETE CASCADE,
      ficha jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  await db`ALTER TABLE public.aqr_hypothesis_cards ENABLE ROW LEVEL SECURITY`;
}

export async function guardarFicha(hypothesisId, ficha) {
  await asegurarFichas();
  const db = sql();
  await db`
    INSERT INTO aqr_hypothesis_cards (hypothesis_id, ficha) VALUES (${hypothesisId}, ${db.json(ficha)})
    ON CONFLICT (hypothesis_id) DO UPDATE SET ficha = EXCLUDED.ficha
  `;
}

export async function listarFichas() {
  if (!(await hayFichas())) return [];
  const db = sql();
  return db`SELECT hypothesis_id, ficha FROM aqr_hypothesis_cards`;
}

export async function listConfirmacionesUI() {
  const db = sql();
  return db`
    SELECT e.hypothesis_id, o.experiment_id, o.veredicto, o.periodo_desde, o.periodo_hasta, o.created_at
    FROM aqr_oos_confirmations o JOIN aqr_experiments e ON e.id = o.experiment_id
    ORDER BY o.created_at DESC, o.id DESC
  `;
}

/** Fuentes revisadas, sin las del buzón privado. */
export async function listFuentesUI() {
  const db = sql();
  return db`
    SELECT s.id, s.titulo, s.url, s.tipo, s.licencia, s.viable, s.viable_razon, s.puntaje, s.familia, s.created_at,
           h.id AS hipotesis_id, h.codigo AS hipotesis_codigo
    FROM aqr_research_sources s
    LEFT JOIN LATERAL (SELECT id, codigo FROM aqr_hypotheses WHERE source_id = s.id ORDER BY id LIMIT 1) h ON true
    WHERE COALESCE(s.licencia, '') NOT LIKE 'Buzón%'
    ORDER BY s.created_at DESC, s.id DESC
  `;
}

/** Costo registrado de toda la investigación (modelo de lenguaje y cómputo). */
export async function costoTotalInvestigacion() {
  const db = sql();
  const [[sesiones], [jobs]] = await Promise.all([
    db`SELECT COALESCE(SUM(costo_llm_usd + costo_compute_usd), 0)::float AS costo FROM aqr_research_sessions`,
    db`SELECT COALESCE(SUM(costo_usd), 0)::float AS costo FROM aqr_compute_jobs WHERE session_id IS NULL`,
  ]);
  return (sesiones?.costo || 0) + (jobs?.costo || 0);
}

/** Configuraciones de otras hipótesis que ya se midieron con datos reales. */
export async function listConfigsMedidas(hipotesisId) {
  const db = sql();
  return db`
    SELECT h.codigo, e.config
    FROM aqr_experiments e JOIN aqr_hypotheses h ON h.id = e.hypothesis_id
    WHERE h.id != ${hipotesisId} AND EXISTS (
      SELECT 1 FROM aqr_backtest_results b
      WHERE b.experiment_id = e.id AND b.proveedor != 'mock' AND b.metricas ->> 'sharpe_sin_ajustar' IS NOT NULL
    )
  `;
}

/* ---------- Publicaciones en redes (una vez por edición y canal) ---------- */

/** Misma definición que supabase/migrations/0023. Sin lectura pública. */
async function asegurarPublicaciones() {
  const db = sql();
  const [{ existe }] = await db`SELECT to_regclass('public.social_posts') IS NOT NULL AS existe`;
  if (existe) return;
  await db`
    CREATE TABLE IF NOT EXISTS public.social_posts (
      edicion text NOT NULL,
      canal text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (edicion, canal)
    )
  `;
  await db`ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY`;
}

/** true si esta edición aún no se había publicado en el canal, y la aparta. */
export async function reclamarPublicacion(edicion, canal) {
  await asegurarPublicaciones();
  const db = sql();
  const filas = await db`
    INSERT INTO social_posts (edicion, canal) VALUES (${edicion}, ${canal})
    ON CONFLICT DO NOTHING RETURNING edicion
  `;
  return filas.length > 0;
}

export async function liberarPublicacion(edicion, canal) {
  const db = sql();
  await db`DELETE FROM social_posts WHERE edicion = ${edicion} AND canal = ${canal}`;
}
