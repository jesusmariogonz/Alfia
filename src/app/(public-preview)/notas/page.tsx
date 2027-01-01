import Link from "next/link";
import { listarPulsoReports } from "@/lib/analytics/pulso-reports";
import { NotaCard } from "@/components/dashboard/nota-card";

export default async function NotasPage() {
  const reportes = await listarPulsoReports(60);

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/" className="hover:underline">Market Pulse</Link> · Notas
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">Notas</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        El archivo de Pulso de Mercado: Weekly Outlook, Weekly Review, Monthly Review, Economía
        semanal y Lo que se espera, todas en un solo lugar.
      </p>

      {reportes.length ? (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {reportes.map((r) => (
            <NotaCard key={r.id} report={r} />
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-text-muted">Todavía no se ha publicado ninguna nota.</p>
      )}
    </div>
  );
}
