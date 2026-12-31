-- Piezas semanales/mensuales de "Pulso de Mercado" que faltaban junto a
-- market_regime_reports (el "Daily"): Weekly Outlook, Weekly Review,
-- Monthly Review, Economía semanal y "Lo que se espera esta semana".
-- Una tabla genérica por tipo + periodo, en vez de 5 tablas casi
-- idénticas -- el contenido de cada una vive en `contenido` (jsonb,
-- forma distinta por tipo) y `postura` solo lo usa economia_semanal.
create table if not exists pulso_reports (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in (
    'weekly_outlook', 'weekly_review', 'monthly_review',
    'economia_semanal', 'lo_que_se_espera'
  )),
  periodo_inicio date not null,
  periodo_fin date not null,
  contenido jsonb not null,
  postura jsonb,
  created_at timestamptz not null default now(),
  unique (tipo, periodo_inicio)
);

create index if not exists pulso_reports_tipo_periodo_idx
  on pulso_reports (tipo, periodo_inicio desc);

alter table pulso_reports enable row level security;

create policy "pulso_reports_select_all" on pulso_reports
  for select
  using (true);
