-- Ficha de evidencia y Discovery Score de cada hipótesis. La aplicación la
-- crea sola si no existe (ver asegurarFichas en src/lib/aqr/db.js). Sin
-- política de lectura pública: solo la lee el servidor.
create table if not exists public.aqr_hypothesis_cards (
  hypothesis_id integer primary key references public.aqr_hypotheses(id) on delete cascade,
  ficha jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.aqr_hypothesis_cards enable row level security;
