-- Análisis diario interpretativo generado por IA (ver
-- /api/cron/market-regime): "Qué importó hoy", el scorecard de
-- Market Regime (Trend/Breadth/Momentum/Volatility/Rates/USD) y los
-- tres horizontes (Swing/Position/Long Term), igual formato que
-- jgonzalez.app/pulso-mercado pero alimentado con datos reales del
-- propio daily report de Alfia.
create table if not exists market_regime_reports (
  id uuid primary key default gen_random_uuid(),
  report_date date not null unique,
  que_importo_hoy text not null,
  scorecard jsonb not null,
  swing text not null,
  position text not null,
  long_term text not null,
  created_at timestamptz not null default now()
);

create index if not exists market_regime_reports_date_idx on market_regime_reports (report_date desc);

alter table market_regime_reports enable row level security;

create policy "market_regime_reports_select_all" on market_regime_reports
  for select
  using (true);
