import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isOwner } from "@/lib/aqr/owner";
import { getAqrStatus } from "@/lib/aqr/remote";
import { AqrControlButtons } from "@/components/admin/aqr-control-buttons";

export default async function AqrAdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!isOwner(user?.email)) {
    redirect("/ajustes");
  }

  let status;
  let error: string | null = null;
  try {
    status = await getAqrStatus();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const pausado = Boolean(status?.config?.pausado);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-semibold text-text">AQR — Control</h1>
        <p className="mt-1 text-sm text-text-muted">
          Panel administrativo del motor de investigación (vive en
          jgonzalez.app) — visible solo para ti.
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
              Proveedor LLM activo: {status?.proveedorLlmActivo ?? "—"}
            </p>
            <div className="mt-4">
              <AqrControlButtons pausado={pausado} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <h2 className="font-display text-sm font-medium text-text">Consumo del mes</h2>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs text-text-muted">
                {JSON.stringify(status?.consumoMes, null, 2)}
              </pre>
            </div>
            <div>
              <h2 className="font-display text-sm font-medium text-text">Sesiones por estado</h2>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs text-text-muted">
                {JSON.stringify(status?.sesionesPorEstado, null, 2)}
              </pre>
            </div>
          </div>

          <div>
            <h2 className="font-display text-sm font-medium text-text">Jobs recientes</h2>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-3 text-xs text-text-muted">
              {JSON.stringify(status?.jobsRecientes, null, 2)}
            </pre>
          </div>
        </>
      )}
    </div>
  );
}
