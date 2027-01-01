import { getServerT } from "@/i18n/server";

/** Bloque reutilizable de una pieza de horizonte (/swing, /position,
 *  /long-term): título + texto + de dónde salió, o un estado vacío.
 *  Puerto de HorizonteBloque.js de jgonzalez.app. */
export async function HorizonteBloque({
  titulo,
  fuente,
  texto,
  vacio,
}: {
  titulo: string;
  fuente: string | null;
  texto: string | null | undefined;
  vacio: string;
}) {
  const t = await getServerT();
  return (
    <div className="border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-text">{titulo}</h2>
        {fuente && <span className="text-xs text-text-muted">{t("horizonte.ultima")} {fuente}</span>}
      </div>
      {texto ? (
        <div className="mt-3 flex flex-col gap-2 text-sm leading-relaxed text-text">
          {texto.split("\n").filter(Boolean).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-text-muted">{vacio}</p>
      )}
    </div>
  );
}
