-- DECIDE ahora puede, además de elegir un dominio de la lista fija,
-- escribir una frase de búsqueda corta en inglés para afinar la
-- consulta a los catálogos académicos (OpenAlex/Semantic
-- Scholar/Crossref/arXiv) cuando su recomendación es más específica que
-- el dominio genérico (ej. "realized semivariance HAR volatility
-- forecasting" en vez de solo "stock market volatility forecasting").
-- Null cuando DECIDE no tiene nada más específico que aportar.
alter table public.aqr_research_decisions
  add column if not exists busqueda_especifica text;
