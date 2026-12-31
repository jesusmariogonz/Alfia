import Link from "next/link";
import { getUltimoMarketRegimeReport } from "@/lib/analytics/market-regime";

export async function HorizonPage({
  titulo,
  descripcion,
  campo,
}: {
  titulo: string;
  descripcion: string;
  campo: "swing" | "position" | "long_term";
}) {
  const report = await getUltimoMarketRegimeReport();
  const texto = report?.[campo];

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/" className="hover:underline">Market Pulse</Link> · {titulo}
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">{titulo}</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">{descripcion}</p>

      {texto ? (
        <div className="mt-6 flex flex-col gap-3 text-sm leading-relaxed text-text">
          {texto.split("\n").filter(Boolean).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {report && (
            <p className="mt-4 text-xs text-text-muted">
              Del análisis del{" "}
              {new Date(report.report_date).toLocaleDateString("es-MX", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              .
            </p>
          )}
        </div>
      ) : (
        <p className="mt-6 text-sm text-text-muted">
          Todavía no se ha publicado el análisis de hoy. Vuelve más tarde.
        </p>
      )}
    </div>
  );
}
