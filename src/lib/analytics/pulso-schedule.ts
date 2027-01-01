/* Calcula la próxima corrida de cada pieza de Pulso de Mercado, en hora de
 * Ciudad de México, a partir de los mismos horarios de los scheduled tasks
 * (CCR triggers) que las generan -- ver CLAUDE.md / sesión de configuración.
 * Puerto de lib/pulsoSchedule.js de jgonzalez.app, adaptado a los 6 tipos
 * de Alfia (incluye economía semanal y "lo que se espera", que no existían
 * en el original). */

export type PulsoTipoSchedule =
  | "market_regime"
  | "weekly_review"
  | "weekly_outlook"
  | "monthly_review"
  | "economia_semanal"
  | "lo_que_se_espera";

// { diasSemana (0=domingo..6=sábado, undefined = todos los días hábiles L-V), hora, minuto }
const HORARIOS: Record<PulsoTipoSchedule, { dias?: number[]; hora: number; minuto: number }> = {
  market_regime: { dias: [1, 2, 3, 4, 5], hora: 7, minuto: 24 },
  weekly_review: { dias: [5], hora: 16, minuto: 0 },
  weekly_outlook: { dias: [0], hora: 12, minuto: 0 },
  monthly_review: { dias: undefined, hora: 7, minuto: 0 }, // día 1 del mes
  economia_semanal: { dias: [5], hora: 13, minuto: 45 },
  lo_que_se_espera: { dias: [0], hora: 18, minuto: 0 },
};

/** Próxima fecha/hora (en America/Mexico_City) en que corre este tipo,
 *  estrictamente después de `ahora`. */
export function proximaCorrida(tipo: PulsoTipoSchedule, ahora = new Date()): Date {
  const { dias, hora, minuto } = HORARIOS[tipo];

  if (tipo === "monthly_review") {
    const cdmxAhora = new Date(ahora.toLocaleString("en-US", { timeZone: "America/Mexico_City" }));
    let candidato = new Date(Date.UTC(cdmxAhora.getFullYear(), cdmxAhora.getMonth(), 1, hora, minuto));
    if (candidato <= cdmxAhora) {
      candidato = new Date(Date.UTC(cdmxAhora.getFullYear(), cdmxAhora.getMonth() + 1, 1, hora, minuto));
    }
    return candidato;
  }

  const cdmxAhora = new Date(ahora.toLocaleString("en-US", { timeZone: "America/Mexico_City" }));
  for (let i = 0; i < 8; i++) {
    const candidato = new Date(cdmxAhora);
    candidato.setDate(cdmxAhora.getDate() + i);
    candidato.setHours(hora, minuto, 0, 0);
    const diaOk = !dias || dias.includes(candidato.getDay());
    if (diaOk && candidato > cdmxAhora) return candidato;
  }
  return cdmxAhora;
}

/** `fecha` viene de proximaCorrida(): sus campos UTC ya representan la
 *  hora de CDMX directamente (truco de conversión de zona horaria), así
 *  que aquí se formatea SIN especificar timeZone -- especificarlo
 *  volvería a desplazar la hora. */
export function formatProximaCorrida(fecha: Date, locale: "es" | "en" = "es"): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-MX", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(fecha);
}
