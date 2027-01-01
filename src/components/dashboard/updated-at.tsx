"use client";

import { InfoModal } from "@/components/ui/info-modal";
import { useLocale } from "@/i18n/provider";

export function UpdatedAt({ iso }: { iso: string | null }) {
  const en = useLocale() === "en";
  const label = iso
    ? new Intl.DateTimeFormat(en ? "en-US" : "es-MX", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso))
    : null;

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-text-muted" suppressHydrationWarning>
      {label
        ? `${en ? "Last updated" : "Última actualización"}: ${label}`
        : en
          ? "No content has been generated for today yet."
          : "Todavía no se ha generado contenido para hoy."}
      <InfoModal title={en ? "Why hasn't this updated?" : "¿Por qué no se ha actualizado?"}>
        {en ? (
          <>
            The content on this page is generated automatically 3 times a day (at the open, midday and close of the
            US market, New York time). Outside those times, or if the generator failed, you will keep seeing the latest
            available version. The indexes, sectors and price moves below are recalculated on every visit with the
            latest available price.
          </>
        ) : (
          <>
        El contenido de esta página se genera automáticamente 3 veces al día
        (en la apertura, a media sesión y al cierre del mercado de EE. UU.,
        horario de Nueva York) — fuera de esos horarios, o si el generador
        automático falló, seguirás viendo la última versión disponible en
        vez de un dato del momento. Los índices, sectores y movimientos de
        precio de abajo sí se recalculan en cada visita con el último precio
        disponible.
          </>
        )}
      </InfoModal>
    </span>
  );
}
