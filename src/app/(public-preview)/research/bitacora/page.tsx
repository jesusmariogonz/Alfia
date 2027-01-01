import Link from "next/link";
import { DECISIONES, DECISIONES_ULTIMA_ACTUALIZACION } from "@/lib/trading/decisiones";

function colorEstado(estado: string): string {
  if (estado.startsWith("Superseded")) return "text-text-muted";
  if (estado.includes("descarte") || estado === "Descartado") return "text-data-down";
  if (estado.includes("Pendiente") || estado === "Propuesto") return "text-gold";
  if (estado.includes("vigente") || estado.includes("reemplaza")) return "text-data-up";
  return "text-text-muted";
}

export default function BitacoraPage() {
  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research" className="hover:underline">Research</Link> · Bitácora de decisiones
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">
        Bitácora de decisiones (ADR)
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Cada cambio de diseño del motor de trading algorítmico queda
        documentado como un ADR (Architecture Decision Record), incluyendo
        las decisiones que después se revirtieron y los experimentos que se
        probaron y se descartaron. {DECISIONES_ULTIMA_ACTUALIZACION} Nada
        aquí se oculta ni se reescribe — una decisión superada por otra
        posterior se marca como tal, nunca se borra.
      </p>

      <div className="mt-6 flex flex-col divide-y divide-border border-y border-border">
        {DECISIONES.map((d) => (
          <div key={d.id} id={`adr-${d.id}`} className="py-4">
            <div className="flex items-center justify-between gap-4">
              <span className="font-data text-xs text-text-muted">ADR {d.id}</span>
              <span className={`text-xs font-medium ${colorEstado(d.estado)}`}>{d.estado}</span>
            </div>
            <p className="mt-1 font-display font-medium text-text">{d.titulo}</p>
            <p className="mt-1 text-sm leading-relaxed text-text-muted">{d.resumen}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
