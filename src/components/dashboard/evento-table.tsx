import Link from "next/link";
import { encontrarNotaParaEvento } from "@/lib/analytics/nota-matching";
import type { EventoCalendario } from "@/types/database";
import { getServerLocale, getServerT } from "@/i18n/server";
import type { Locale } from "@/i18n/dictionaries";

function fechaCorta(fecha: string, locale: Locale): string {
  return new Date(`${fecha}T00:00:00Z`).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** Tabla de eventos de calendario (macro, resultados, proyecciones),
 *  cada fila con liga a la nota que le dio seguimiento una vez que
 *  existe. */
export async function EventoTable({ filas }: { filas: EventoCalendario[] }) {
  if (!filas.length) return null;
  const [notas, locale, t] = await Promise.all([
    Promise.all(filas.map((f) => encontrarNotaParaEvento(f.fecha, f.claveBusqueda))),
    getServerLocale(),
    getServerT(),
  ]);

  return (
    <table className="mt-2 w-full border-collapse text-sm">
      <thead>
        <tr className="border-b border-border text-left text-xs font-medium uppercase tracking-wide text-text-muted">
          <th className="py-1.5 pr-3">{t("eventoTable.fecha")}</th>
          <th className="py-1.5 pr-3">{t("eventoTable.evento")}</th>
          <th className="py-1.5">{t("eventoTable.nota")}</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f, i) => (
          <tr key={i} className="border-b border-border/60 align-top">
            <td className="whitespace-nowrap py-1.5 pr-3 text-text-muted">
              {fechaCorta(f.fecha, locale)}
              {f.hora && <span className="block text-xs">{f.hora}</span>}
            </td>
            <td className="py-1.5 pr-3 text-text">{f.evento}</td>
            <td className="py-1.5">
              {notas[i] ? (
                <Link href={notas[i]!.href} className="text-green-bright hover:underline">
                  {notas[i]!.etiqueta} →
                </Link>
              ) : (
                <span className="text-text-muted">—</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
