-- Research Library: sincronización de solo lectura desde el motor AQR
-- (jgonzalez.app) y, más adelante, desde pulso-research-lab. Nunca se
-- escribe desde el navegador del usuario — solo el cron de sincronización
-- (service role) y, para el panel de control, llamadas server-side a la
-- API remota de AQR (nunca se guarda el secreto en esta base de datos).

create table if not exists public.research_experiments (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('aqr', 'pulso-research-lab')),
  external_id text not null,
  codigo text not null,
  nombre text not null,
  clasificacion text,
  clasificacion_razon text,
  universo jsonb,
  n_universo integer,
  series_macro jsonb,
  metricas jsonb,
  creado_el timestamptz,
  synced_at timestamptz not null default now(),
  unique (source, external_id)
);

create index if not exists research_experiments_clasificacion_idx
  on public.research_experiments (clasificacion);

alter table public.research_experiments enable row level security;

create policy "Cualquiera puede leer la research library"
  on public.research_experiments for select
  using (true);

-- Solo el service role (cron) escribe; sin políticas de insert/update
-- para usuarios normales a propósito.
