-- AQR-100 (causalidad de Granger sobre ~100 acciones) reveló un bug real:
-- el backtest puede terminar sin métricas (ERROR del proveedor, job huérfano,
-- excepción no capturada en el cómputo) y el motor (ciclo.js, control/route.js)
-- inserta metricas: null a propósito para marcar ese resultado como "sin
-- métricas reales" y reintentar con código regenerado (ver el chequeo
-- `if (!resultado.metricas)` en ambos archivos, y `WHERE metricas IS NOT NULL`
-- en db.js). La columna era NOT NULL, así que esa inserción legítima
-- tronaba con "null value in column metricas violates not-null constraint"
-- en vez de dejar que el motor siguiera de largo con gracia.
alter table public.aqr_backtest_results alter column metricas drop not null;
