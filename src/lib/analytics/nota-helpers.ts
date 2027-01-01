import type { PulsoReport } from "@/types/database";
import { PULSO_TIPO_INFO } from "@/types/database";

function fechaLarga(fecha: string): string {
  return new Date(`${fecha}T00:00:00Z`).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function mesLargo(fecha: string): string {
  return new Date(`${fecha}T00:00:00Z`).toLocaleDateString("es-MX", { month: "long", year: "numeric" });
}

/** Título legible de una pieza para el archivo/tarjeta, según su tipo. */
export function tituloDeNota(report: PulsoReport): string {
  const base = PULSO_TIPO_INFO[report.tipo].titulo;
  if (report.tipo === "monthly_review") return `${base} — ${mesLargo(report.periodo_inicio)}`;
  return `${base} — semana del ${fechaLarga(report.periodo_inicio)}`;
}

/** El campo "resumen/bajada" de `contenido`, sea cual sea su nombre en
 *  este tipo -- para la tarjeta del archivo. */
export function resumenDeNota(report: PulsoReport): string {
  const c = report.contenido as Record<string, unknown>;
  const valor = c.resumen ?? c.bajada;
  return typeof valor === "string" ? valor : "";
}

/** Ruta de detalle de una pieza dentro del archivo. */
export function hrefDeNota(report: PulsoReport): string {
  return `/notas/${report.tipo}/${report.periodo_inicio}`;
}
