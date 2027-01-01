import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import type { ResearchExperiment } from "@/types/database";

const CLASIFICACION_TONE: Record<string, string> = {
  VALIDATED: "text-data-up",
  REJECTED: "text-data-down",
  MIXED: "text-gold",
  INCONCLUSIVE: "text-gold",
  LOCKED: "text-text-muted",
  PROPUESTA: "text-text-muted",
};

function tone(clasificacion: string | null): string {
  if (!clasificacion) return "text-text-muted";
  return CLASIFICACION_TONE[clasificacion] ?? "text-text-muted";
}

export default async function ResearchPage() {
  const supabase = await createClient();
  const { data: experimentos } = await supabase
    .from("research_experiments")
    .select("*")
    .order("creado_el", { ascending: false })
    .returns<ResearchExperiment[]>();

  const rows = experimentos ?? [];

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-text">Research</h1>
      <p className="mt-1 text-sm text-text-muted">
        Hipótesis investigadas por AQR (Autonomous Quant Researcher), el
        motor de investigación cuantitativa detrás de Alfia — con su
        veredicto real, ganadoras y rechazadas por igual. No es
        asesoría de inversión: es el registro honesto de qué se probó y
        qué pasó.
      </p>

      <div className="mt-3 flex flex-col gap-2">
        <Link href="/research/bitacora" className="text-sm font-medium text-green-bright hover:underline">
          Ver bitácora de decisiones (ADR) del motor de trading →
        </Link>
        <Link href="/research/resumen-semanal" className="text-sm font-medium text-green-bright hover:underline">
          Ver resumen semanal de trading →
        </Link>
        <Link href="/research/papers" className="text-sm font-medium text-green-bright hover:underline">
          Ver papers de AQR →
        </Link>
        <Link href="/research/hipotesis" className="text-sm font-medium text-green-bright hover:underline">
          Ver Hypothesis Lab →
        </Link>
        <Link href="/research/experimentos" className="text-sm font-medium text-green-bright hover:underline">
          Ver Experiment Lab →
        </Link>
        <Link href="/research/modelos" className="text-sm font-medium text-green-bright hover:underline">
          Ver Model Intelligence →
        </Link>
        <Link href="/research/explorador" className="text-sm font-medium text-green-bright hover:underline">
          Ver Research Explorer →
        </Link>
        <Link href="/research/conocimiento" className="text-sm font-medium text-green-bright hover:underline">
          Ver Knowledge Base →
        </Link>
        <Link href="/research/paper-trading" className="text-sm font-medium text-green-bright hover:underline">
          Ver Paper Trading →
        </Link>
        <Link href="/research/control" className="text-sm font-medium text-green-bright hover:underline">
          Ver AQR Control Center →
        </Link>
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 text-sm text-text-muted">
          Todavía no hay investigación sincronizada.
        </p>
      ) : (
        <div className="mt-6 flex flex-col divide-y divide-border border-y border-border">
          {rows.map((r) => (
            <details key={r.id} className="group py-3">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-2 py-2 marker:content-none">
                <span className="flex items-start gap-2">
                  <span className="mt-0.5 text-text-muted transition-transform group-open:rotate-90">›</span>
                  <span>
                    <span className="font-data text-sm text-text-muted">{r.codigo}</span>
                    <p className="text-sm text-text">{r.nombre}</p>
                  </span>
                </span>
                <span className={`shrink-0 text-xs font-semibold ${tone(r.clasificacion)}`}>
                  {r.clasificacion ?? "—"}
                </span>
              </summary>
              <div className="flex flex-col gap-2 px-2 pb-2 pl-8 pt-1 text-sm text-text-muted">
                {r.clasificacion_razon && <p>{r.clasificacion_razon}</p>}
                {r.universo && r.universo.length > 0 && (
                  <p className="text-xs">
                    Universo ({r.n_universo ?? r.universo.length}): {r.universo.slice(0, 12).join(", ")}
                    {r.universo.length > 12 ? "…" : ""}
                  </p>
                )}
                {r.creado_el && (
                  <p className="text-xs">
                    {new Date(r.creado_el).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
