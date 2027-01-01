/* Revisión barata antes de gastar código y cómputo en un backtest. Bloquea
   solo dos cosas inequívocas: una muestra demasiado corta para juzgar nada y
   una configuración idéntica a otra ya medida. Módulo puro. */

const MIN_ANIOS = { horaria: 1, diaria: 3, semanal: 5, quincenal: 5, mensual: 8, trimestral: 10 };

const firma = (c) =>
  JSON.stringify([
    [...(c?.universo || [])].sort(),
    c?.frecuencia ?? null,
    c?.periodo_inicio ?? null,
    c?.periodo_fin ?? null,
    c?.parametros ?? null,
    c?.metodologia ?? null,
    [...(c?.series_macro || [])].sort(),
    [...(c?.fundamentales || [])].sort(),
  ]);

/** @param {{config: object, frecuencia: string, previos: {codigo: string, config: object}[]}} args */
export function revisarAntesDeProbar({ config, frecuencia, previos = [] }) {
  const motivos = [];
  if (!Array.isArray(config?.universo) || config.universo.length === 0) motivos.push("the design lists no assets");
  const anios = (Date.parse(config?.periodo_fin) - Date.parse(config?.periodo_inicio)) / (365.25 * 86_400_000);
  const minimo = MIN_ANIOS[frecuencia] ?? 3;
  if (Number.isFinite(anios) && anios < minimo) motivos.push(`only ${anios.toFixed(1)} years of data for a ${frecuencia} rule (needs ${minimo})`);
  const igual = previos.find((p) => p.config && firma(p.config) === firma(config));
  if (igual) motivos.push(`same assets, period, parameters and method as ${igual.codigo}`);
  return { ok: motivos.length === 0, motivos };
}
