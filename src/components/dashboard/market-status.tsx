"use client";

import { useEffect, useState } from "react";
import { translate, type Locale } from "@/i18n/dictionaries";
import { useLocale } from "@/i18n/provider";

function nyParts(date: Date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: get("weekday"),
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
  };
}

/** Convierte un año/mes/día + 09:30 hora de Nueva York al instante UTC real (ajusta DST). */
function nyWallTimeToUtc(year: number, month: number, day: number, hour: number, minute: number): Date {
  let guess = new Date(Date.UTC(year, month, day, hour, minute));
  for (let i = 0; i < 3; i++) {
    const got = nyParts(guess);
    const gotMinutes = got.hour * 60 + got.minute;
    const wantMinutes = hour * 60 + minute;
    const diff = wantMinutes - gotMinutes;
    if (diff === 0) break;
    guess = new Date(guess.getTime() + diff * 60_000);
  }
  return guess;
}

const nyDateFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function nyYmd(date: Date) {
  const parts = nyDateFmt.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

/** N-ésimo día de la semana (0=domingo) de un mes (1-indexado), ej. el
 *  3er lunes de enero. */
function nthWeekday(year: number, month: number, weekday: number, n: number): number {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const firstWeekday = first.getUTCDay();
  const offset = (weekday - firstWeekday + 7) % 7;
  return 1 + offset + (n - 1) * 7;
}

/** Último día de la semana (0=domingo) de un mes, ej. el último lunes de mayo. */
function lastWeekday(year: number, month: number, weekday: number): number {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const last = new Date(Date.UTC(year, month - 1, lastDay));
  const lastWd = last.getUTCDay();
  const diff = (lastWd - weekday + 7) % 7;
  return lastDay - diff;
}

/** Domingo de Pascua (algoritmo de Gauss/Meeus), para derivar Good Friday
 *  (feriado bursátil en EU, único que no se corre si cae en fin de semana
 *  porque nunca cae en fin de semana). */
function easterSunday(year: number): { m: number; d: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d2 = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d2 - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m2 = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m2 + 114) / 31);
  const day = ((h + l - 7 * m2 + 114) % 31) + 1;
  return { m: month, d: day };
}

/** Fija el feriado al viernes anterior si cae en sábado, o al lunes
 *  siguiente si cae en domingo -- la regla estándar de NYSE/Nasdaq para
 *  sus feriados de fecha fija (Año Nuevo, 4 de julio, Navidad, etc). */
function observado(year: number, month: number, day: number): { m: number; d: number } {
  const wd = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  if (wd === 6) return { m: month, d: day - 1 };
  if (wd === 0) return { m: month, d: day + 1 };
  return { m: month, d: day };
}

/** Feriados bursátiles de EU (NYSE/Nasdaq) para un año dado -- mercado
 *  cerrado todo el día. No incluye los días de cierre anticipado (ej.
 *  víspera de Acción de Gracias), que no afectan si el mercado está
 *  abierto o cerrado, solo a qué hora cierra. */
function feriadosBursatiles(year: number): Set<string> {
  const fechas: { m: number; d: number }[] = [
    observado(year, 1, 1), // Año Nuevo
    { m: 1, d: nthWeekday(year, 1, 1, 3) }, // MLK Day: 3er lunes de enero
    { m: 2, d: nthWeekday(year, 2, 1, 3) }, // Washington's Birthday: 3er lunes de febrero
    (() => { const e = easterSunday(year); const gf = new Date(Date.UTC(year, e.m - 1, e.d - 2)); return { m: gf.getUTCMonth() + 1, d: gf.getUTCDate() }; })(), // Good Friday
    { m: 5, d: lastWeekday(year, 5, 1) }, // Memorial Day: último lunes de mayo
    observado(year, 6, 19), // Juneteenth
    observado(year, 7, 4), // Día de la Independencia
    { m: 9, d: nthWeekday(year, 9, 1, 1) }, // Labor Day: 1er lunes de septiembre
    { m: 11, d: nthWeekday(year, 11, 4, 4) }, // Thanksgiving: 4to jueves de noviembre
    observado(year, 12, 25), // Navidad
  ];
  return new Set(fechas.map((f) => `${year}-${f.m}-${f.d}`));
}

function esFeriadoBursatil(y: number, m: number, d: number): boolean {
  return feriadosBursatiles(y).has(`${y}-${m}-${d}`);
}

function computeStatus(now: Date, locale: Locale) {
  const { weekday, hour, minute } = nyParts(now);
  const { y, m, d } = nyYmd(now);
  const isWeekday = !["Sat", "Sun"].includes(weekday) && !esFeriadoBursatil(y, m, d);
  const minutesNow = hour * 60 + minute;
  const openMinutes = 9 * 60 + 30;
  const closeMinutes = 16 * 60;

  const isOpen = isWeekday && minutesNow >= openMinutes && minutesNow < closeMinutes;

  const localFmt = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-MX", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  if (isOpen) {
    return { open: true, label: translate(locale, "marketStatus.abierto") };
  }

  // Busca el próximo día hábil (ni fin de semana ni feriado bursátil):
  // hoy mismo si aún no abrió, si no el siguiente día disponible.
  const startOffset = isWeekday && minutesNow < openMinutes ? 0 : 1;
  let daysAhead = startOffset;
  for (let i = startOffset; i < startOffset + 10; i++) {
    const candidate = new Date(now.getTime() + i * 24 * 60 * 60 * 1000);
    const candidateYmd = nyYmd(candidate);
    if (
      !["Sat", "Sun"].includes(nyParts(candidate).weekday) &&
      !esFeriadoBursatil(candidateYmd.y, candidateYmd.m, candidateYmd.d)
    ) {
      daysAhead = i;
      break;
    }
  }

  const target = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);

  // Año/mes/día en NY del día objetivo, para anclar correctamente la apertura de 9:30.
  const targetYmd = nyYmd(target);
  const nextOpenUtc = nyWallTimeToUtc(targetYmd.y, targetYmd.m - 1, targetYmd.d, 9, 30);

  return {
    open: false,
    label: `${translate(locale, "marketStatus.cerrado")} ${localFmt.format(nextOpenUtc)}`,
  };
}

export function MarketStatus() {
  const locale = useLocale();
  const [status, setStatus] = useState<{ open: boolean; label: string } | null>(null);

  useEffect(() => {
    function update() {
      setStatus(computeStatus(new Date(), locale));
    }
    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, [locale]);

  if (!status) return null;

  return (
    <span className="flex items-center gap-1.5 text-xs text-text-muted">
      <span className={`h-1.5 w-1.5 rounded-full ${status.open ? "bg-data-up" : "bg-text-muted"}`} />
      {status.label}
    </span>
  );
}
