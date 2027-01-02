import { createClient } from "@/lib/supabase/server";
import type { ResearchExperiment } from "@/types/database";
import { getLab } from "@/lib/aqr/ui/data";
import { slim } from "@/lib/aqr/ui/model";
import { date } from "@/lib/aqr/ui/format";
import { enDeep } from "@/lib/i18n/aqr-en";
import { ErrorState, PageHeader } from "@/components/aqr/ui";
import { LabExplorer } from "@/components/aqr/lab-explorer";

export default async function LabPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const { status = "all", q = "" } = await searchParams;
  const supabase = await createClient();
  const [lab, { data: rows }] = await Promise.all([
    getLab(),
    supabase.from("research_experiments").select("*").order("creado_el", { ascending: false }).returns<ResearchExperiment[]>(),
  ]);
  const library = enDeep(rows ?? []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Experiments"
        intro="Every hypothesis the lab has stated and where it stands: hypothesis, experiment, backtest, validation, decision. Open one to see the full evidence."
      />
      {lab ? (
        <LabExplorer key={`${status}-${q}`} items={lab.research.map(slim)} initialStatus={status} initialQuery={q} />
      ) : (
        <ErrorState />
      )}

      {library.length > 0 && (
        <details className="panel p-4">
          <summary className="cursor-pointer font-display text-sm font-semibold text-text">
            Research library ({library.length})
            <span className="ml-2 font-body text-xs font-normal text-text-muted">synced summaries, including the Pulso research lab</span>
          </summary>
          <ul className="mt-3 divide-y divide-border">
            {library.map((r) => (
              <li key={r.id} className="py-2.5">
                <p className="flex flex-wrap items-baseline gap-2 text-sm">
                  <span className="font-data text-xs text-text-muted">{r.codigo}</span>
                  <span className="min-w-0 flex-1 text-text">{r.nombre}</span>
                  <span className="text-xs font-semibold text-text-muted">{r.clasificacion ?? "—"}</span>
                </p>
                <p className="mt-1 text-[11px] text-text-muted">
                  {r.source === "aqr" ? "AQR engine" : "Pulso research lab"} · {date(r.creado_el)}
                  {r.universo?.length ? ` · ${r.n_universo ?? r.universo.length} assets` : ""}
                </p>
                {r.clasificacion_razon && (
                  <details className="mt-1 text-xs text-text-muted">
                    <summary className="cursor-pointer hover:text-text">Why</summary>
                    <p className="mt-1">{r.clasificacion_razon}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
