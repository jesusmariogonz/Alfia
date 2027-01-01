-- Columnas de caché para la traducción al inglés del contenido dinámico
-- generado por los triggers de CCR (que siguen escribiendo en español).
-- Se llenan bajo demanda desde src/lib/i18n/traducir-contenido.ts la
-- primera vez que alguien pide una pieza en locale "en"; nunca se
-- regeneran aquí, solo se cachean.

alter table public.pulso_reports
  add column if not exists contenido_en jsonb;

alter table public.market_regime_reports
  add column if not exists contenido_en jsonb;
