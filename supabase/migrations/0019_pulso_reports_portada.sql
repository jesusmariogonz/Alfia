-- Portada generada (OpenAI) para cada pieza de "Pulso de Mercado" semanal/
-- mensual, y el archivo histórico: antes solo se guardaba/mostraba la más
-- reciente por tipo; ahora cada fila queda accesible por su propia URL.
alter table pulso_reports
  add column if not exists cover_url text;
