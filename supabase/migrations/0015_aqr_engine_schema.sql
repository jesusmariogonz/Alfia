-- Motor AQR (Autonomous Quant Researcher) — migrado completo desde
-- jesus-site (schema `aqr` en Neon) hacia Supabase de Alfia, para que
-- Alfia deje de depender de jgonzalez.app. Mismas tablas, mismas
-- columnas y mismos checks que el original (ver lib/aqr/engine/ciclo.js
-- y lib/aqr/db.js de jesus-site) — solo con prefijo `aqr_` en el schema
-- `public` en vez de un schema `aqr` aparte, para que el cliente de
-- Supabase que ya usa el resto de Alfia funcione sin configuración
-- adicional de schemas expuestos.

create table if not exists public.aqr_research_sessions (
  id serial primary key,
  estado text not null default 'EN_CURSO'
    check (estado in ('EN_CURSO', 'COMPLETADO', 'SALTADO_PRESUPUESTO', 'ERROR')),
  etapa_actual text,
  disparado_por text not null default 'manual' check (disparado_por in ('manual', 'programado')),
  costo_llm_usd numeric(12, 6) not null default 0,
  costo_compute_usd numeric(12, 6) not null default 0,
  notas text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists public.aqr_research_sources (
  id serial primary key,
  session_id integer references public.aqr_research_sessions(id) on delete set null,
  titulo text not null,
  url text,
  tipo text not null default 'otro' check (tipo in ('paper', 'repo', 'dataset', 'otro')),
  licencia text,
  resumen text,
  created_at timestamptz not null default now(),
  viable boolean,
  viable_razon text,
  revisada_en timestamptz,
  publicada_repo_abierto_at timestamptz,
  puntaje integer,
  familia text
);

create table if not exists public.aqr_hypotheses (
  id serial primary key,
  session_id integer references public.aqr_research_sessions(id) on delete set null,
  codigo text unique not null,
  nombre text not null,
  descripcion text not null,
  fundamento text,
  universo text,
  horizonte text,
  metrica_exito text,
  riesgos text,
  estado text not null default 'PROPOSED'
    check (estado in ('PROPOSED', 'DESIGNED', 'EXPERIMENTAL', 'VALIDATED', 'REJECTED', 'INCONCLUSIVE', 'MIXED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  source_id integer references public.aqr_research_sources(id) on delete set null,
  publicada_repo_abierto_at timestamptz,
  parent_id integer references public.aqr_hypotheses(id) on delete set null,
  version integer not null default 1,
  cambio text
);

create table if not exists public.aqr_experiments (
  id serial primary key,
  hypothesis_id integer not null references public.aqr_hypotheses(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  dataset_hash text,
  estado text not null default 'PENDIENTE'
    check (estado in ('PENDIENTE', 'CORRIENDO', 'COMPLETADO', 'ERROR')),
  created_at timestamptz not null default now(),
  codigo_senal text,
  desarrollo_ok boolean,
  desarrollo_error text,
  codigo_comparacion text,
  intentos_develop_fallidos integer not null default 0
);

create table if not exists public.aqr_backtest_results (
  id serial primary key,
  experiment_id integer not null references public.aqr_experiments(id) on delete cascade,
  metricas jsonb not null default '{}'::jsonb,
  veredicto text,
  created_at timestamptz not null default now(),
  proveedor text not null default 'mock',
  clasificacion text,
  clasificacion_razon text
);

create table if not exists public.aqr_research_decisions (
  id serial primary key,
  session_id integer references public.aqr_research_sessions(id) on delete set null,
  siguiente_paso text not null,
  razon text not null,
  created_at timestamptz not null default now(),
  dominio text
);

create table if not exists public.aqr_compute_jobs (
  id serial primary key,
  session_id integer references public.aqr_research_sessions(id) on delete set null,
  tipo text not null,
  proveedor text not null default 'modal',
  estado text not null default 'PENDIENTE'
    check (estado in ('PENDIENTE', 'CORRIENDO', 'COMPLETADO', 'ERROR')),
  duracion_ms integer,
  costo_usd numeric(12, 6) not null default 0,
  error text,
  created_at timestamptz not null default now(),
  experiment_id integer references public.aqr_experiments(id) on delete set null,
  job_id_proveedor text
);

create table if not exists public.aqr_learning_records (
  id serial primary key,
  session_id integer references public.aqr_research_sessions(id) on delete set null,
  hypothesis_id integer references public.aqr_hypotheses(id) on delete set null,
  tipo text not null default 'nota' check (tipo in ('nota', 'hallazgo_positivo', 'hallazgo_negativo', 'sesgo_detectado')),
  contenido text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_datasets (
  id serial primary key,
  nombre text not null,
  descripcion text,
  hash text,
  ruta_blob text,
  n_filas integer,
  ventana_inicio date,
  ventana_fin date,
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_features (
  id serial primary key,
  nombre text unique not null,
  dominio text,
  descripcion text,
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_model_versions (
  id serial primary key,
  parent_version_id integer references public.aqr_model_versions(id) on delete set null,
  nombre text not null,
  arquitectura text not null,
  dataset_id integer references public.aqr_datasets(id) on delete set null,
  hiperparametros jsonb not null default '{}'::jsonb,
  metricas_oos jsonb not null default '{}'::jsonb,
  estado text not null default 'CANDIDATO'
    check (estado in ('CANDIDATO', 'ACTIVO', 'SOMBRA', 'RETIRADO')),
  proveedor text not null default 'mock',
  created_at timestamptz not null default now(),
  modelo_texto text,
  columnas_modelo jsonb
);

create table if not exists public.aqr_training_runs (
  id serial primary key,
  model_version_id integer references public.aqr_model_versions(id) on delete set null,
  dataset_id integer references public.aqr_datasets(id) on delete set null,
  ventana_train_inicio date,
  ventana_train_fin date,
  ventana_val_inicio date,
  ventana_val_fin date,
  estado text not null default 'PENDIENTE'
    check (estado in ('PENDIENTE', 'CORRIENDO', 'COMPLETADO', 'ERROR')),
  proveedor text not null default 'mock',
  duracion_ms integer,
  costo_usd numeric(12, 6) not null default 0,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_control_settings (
  clave text primary key,
  valor jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.aqr_policy_evaluations (
  id serial primary key,
  backtest_result_id integer not null references public.aqr_backtest_results(id) on delete cascade,
  hypothesis_id integer references public.aqr_hypotheses(id) on delete set null,
  perfil text not null,
  policy_version text not null,
  estado text not null check (estado in ('PASS', 'CONDITIONAL', 'FAIL', 'INSUFFICIENT_DATA')),
  parametros jsonb not null default '{}'::jsonb,
  criterios_cumplidos jsonb not null default '[]'::jsonb,
  criterios_incumplidos jsonb not null default '[]'::jsonb,
  explicacion text not null,
  recomendacion text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_oos_confirmations (
  id serial primary key,
  experiment_id integer not null references public.aqr_experiments(id) on delete cascade,
  periodo_desde text not null,
  periodo_hasta text not null,
  metricas jsonb,
  veredicto text not null,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_observaciones (
  id serial primary key,
  experiment_id integer not null unique references public.aqr_experiments(id) on delete cascade,
  session_id integer,
  motivo text not null,
  inicio text not null,
  estado text not null default 'ACTIVA',
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_observacion_pesos (
  observacion_id integer not null references public.aqr_observaciones(id) on delete cascade,
  fecha text not null,
  pesos jsonb not null,
  created_at timestamptz not null default now(),
  primary key (observacion_id, fecha)
);

create table if not exists public.aqr_paper_deployments (
  id serial primary key,
  experiment_id integer not null references public.aqr_experiments(id) on delete cascade,
  hypothesis_id integer references public.aqr_hypotheses(id) on delete set null,
  capital_asignado_usd numeric(14, 2) not null,
  estado text not null default 'ACTIVA' check (estado in ('ACTIVA', 'PAUSADA', 'DETENIDA')),
  activada_at timestamptz not null default now(),
  desactivada_at timestamptz,
  created_at timestamptz not null default now(),
  pico_valor_usd numeric
);

create table if not exists public.aqr_paper_weight_snapshots (
  id serial primary key,
  deployment_id integer not null references public.aqr_paper_deployments(id) on delete cascade,
  fecha_pesos text not null,
  pesos jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_paper_positions (
  id serial primary key,
  deployment_id integer not null references public.aqr_paper_deployments(id) on delete cascade,
  snapshot_id integer references public.aqr_paper_weight_snapshots(id) on delete set null,
  symbol text not null,
  instrument_id integer,
  direccion text not null check (direccion in ('buy', 'sellShort', 'close')),
  monto_usd numeric(14, 2),
  estado text not null default 'PROPUESTA' check (estado in ('PROPUESTA', 'EJECUTADA', 'CERRADA', 'RECHAZADA', 'EXPIRADA')),
  etoro_order_id text,
  etoro_position_id text,
  nota text,
  created_at timestamptz not null default now(),
  resuelto_at timestamptz,
  precio_entrada numeric
);

create table if not exists public.aqr_model_predictions (
  id serial primary key,
  experiment_id integer not null references public.aqr_experiments(id) on delete cascade,
  model_version_id integer references public.aqr_model_versions(id) on delete set null,
  probabilidad numeric(8, 6) not null,
  features jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_backtest_series (
  backtest_result_id integer primary key references public.aqr_backtest_results(id) on delete cascade,
  series jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.aqr_intentos (
  id serial primary key,
  experiment_id integer not null references public.aqr_experiments(id) on delete cascade,
  hypothesis_id integer references public.aqr_hypotheses(id) on delete set null,
  backtest_result_id integer references public.aqr_backtest_results(id) on delete set null,
  familia text not null,
  variables_previas jsonb not null default '{}'::jsonb,
  huella_config text not null,
  huella_codigo text,
  policy_version text not null,
  tipo_falla text,
  detalle text,
  created_at timestamptz not null default now(),
  resuelto_at timestamptz
);

-- Arranca pausado por diseño (igual que el original): la autonomía real
-- se enciende a propósito desde el Control Center, nunca por defecto.
insert into public.aqr_control_settings (clave, valor)
values ('config', '{"pausado": true, "presupuesto_mensual_usd": 50, "limite_experimentos_mes": 20, "limite_ciclo_minutos": 30}'::jsonb)
on conflict (clave) do nothing;

-- RLS: todo de solo lectura pública (igual que hoy en Alfia vía la API
-- de jesus-site) — solo el service role (API routes del propio Alfia)
-- escribe.
do $$
declare
  t text;
begin
  for t in
    select unnest(array[
      'aqr_research_sessions','aqr_research_sources','aqr_hypotheses','aqr_experiments',
      'aqr_backtest_results','aqr_research_decisions','aqr_compute_jobs','aqr_learning_records',
      'aqr_datasets','aqr_features','aqr_model_versions','aqr_training_runs','aqr_control_settings',
      'aqr_policy_evaluations','aqr_oos_confirmations','aqr_observaciones','aqr_observacion_pesos',
      'aqr_paper_deployments','aqr_paper_weight_snapshots','aqr_paper_positions','aqr_model_predictions',
      'aqr_backtest_series','aqr_intentos'
    ])
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', 'Cualquiera puede leer ' || t, t);
    execute format(
      'create policy %I on public.%I for select using (true)',
      'Cualquiera puede leer ' || t, t
    );
  end loop;
end $$;

-- Registro de llamadas a Claude (costo/latencia/éxito), usado por
-- lib/llm/cliente.js — portado de jesus-site (lib/db.js), tabla
-- separada de todo lo demás en public (no tiene relación con las
-- tablas aqr_* ni con el resto de Alfia).
create table if not exists public.llm_llamadas (
  id serial primary key,
  task_id text not null,
  tipo_tarea text not null,
  modelo text not null,
  tier text not null,
  tokens_entrada integer not null default 0,
  tokens_salida integer not null default 0,
  costo_usd numeric(12, 6) not null default 0,
  latencia_ms integer not null default 0,
  exito boolean not null,
  http_status integer,
  escalada_desde text,
  razon_escalacion text,
  razon_routing text,
  created_at timestamptz not null default now()
);
create index if not exists llm_llamadas_created_idx on public.llm_llamadas (created_at desc);
alter table public.llm_llamadas enable row level security;
drop policy if exists "Solo lectura publica de llm_llamadas" on public.llm_llamadas;
create policy "Solo lectura publica de llm_llamadas" on public.llm_llamadas for select using (true);
