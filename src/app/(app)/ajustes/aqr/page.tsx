import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isOwner } from "@/lib/aqr/owner";
import { getControlSettings, getConsumoMes, contarSesionesPorEstado, listComputeJobs } from "@/lib/aqr/db";
import { listarProveedoresLlm } from "@/lib/aqr/llm";
import { consultarSaldoDeepSeek } from "@/lib/llm/deepseek";
import { AqrControlButtons } from "@/components/admin/aqr-control-buttons";

export default async function AqrAdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!isOwner(user?.email)) {
    redirect("/ajustes");
  }

  let config: Record<string, unknown> | null = null;
  let consumoMes: number | null = null;
  let sesionesPorEstado: Record<string, number> | null = null;
  let jobsRecientes: unknown[] | null = null;
  const proveedorLlmActivo = process.env.AQR_LLM_PROVIDER || "anthropic";
  let error: string | null = null;

  try {
    [config, consumoMes, sesionesPorEstado, jobsRecientes] = await Promise.all([
      getControlSettings(),
      getConsumoMes(),
      contarSesionesPorEstado(),
      listComputeJobs(20),
    ]);
    listarProveedoresLlm();
    await consultarSaldoDeepSeek().catch(() => null);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const pausado = Boolean(config?.pausado);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-semibold text-text">AQR — Control</h1>
        <p className="mt-1 text-sm text-text-muted">
          Panel administrativo del motor de investigación — corre
          directo en Alfia, visible solo para ti.
        </p>
      </div>

      {error ? (
        <p className="text-sm text-data-down">No se pudo conectar con AQR: {error}</p>
      ) : (
        <>
          <div className="border-y border-border p-5">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${pausado ? "bg-data-down" : "bg-data-up"}`} />
              <p className="text-sm font-medium text-text">
                {pausado ? "Pausado" : "Activo"}
              </p>
            </div>
            <p className="mt-1 text-xs text-text-muted">
              Proveedor LLM activo: {proveedorLlmActivo}
            </p>
            <div className="mt-4">
              <AqrControlButtons pausado={pausado} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <h2 className="font-display text-sm font-medium text-text">Consumo del mes</h2>
              <p className="mt-2 font-data text-sm text-text">${consumoMes?.toFixed(2) ?? "0.00"}</p>
            </div>
            <div>
              <h2 className="font-display text-sm font-medium text-text">Sesiones por estado</h2>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs text-text-muted">
                {JSON.stringify(sesionesPorEstado, null, 2)}
              </pre>
            </div>
          </div>

          <div>
            <h2 className="font-display text-sm font-medium text-text">Jobs recientes</h2>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs text-text-muted">
              {JSON.stringify(jobsRecientes, null, 2)}
            </pre>
          </div>
        </>
      )}
    </div>
  );
}
