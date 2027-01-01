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
        <Link href="/research/technical" className="hover:underline">Technical</Link> · Decision log
      </p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-text">
        Decision log (ADR)
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-text-muted">
        Every design change of the algorithmic trading engine is documented as an
        Architecture Decision Record, including decisions later reverted and
        experiments that were tried and dropped. Nothing here is hidden or
        rewritten: a superseded decision is marked as such, never deleted. The
        entries are shown in Spanish, as originally written.
        <span className="mt-1 block" lang="es">{DECISIONES_ULTIMA_ACTUALIZACION}</span>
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
