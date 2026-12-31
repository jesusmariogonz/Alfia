import { fetchMarketSnapshot, esInvertido, type FilaSnapshot } from "@/lib/mercados/snapshot";

function signoDeCambio(cambio: string): number | null {
  if (cambio.trim().startsWith("-")) return -1;
  if (cambio.trim().startsWith("+")) return 1;
  return null;
}

function claseColor(activo: string, cambio: string): string {
  const signo = signoDeCambio(cambio);
  if (signo == null) return "text-text-muted";
  const favorable = esInvertido(activo) ? signo < 0 : signo > 0;
  return favorable ? "text-data-up" : "text-data-down";
}

export async function MarketSnapshotTable() {
  let filas: FilaSnapshot[] = [];
  try {
    filas = await fetchMarketSnapshot();
  } catch {
    filas = [];
  }

  return (
    <div className="p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-text">Market Snapshot</p>
        <p className="text-xs text-text-muted">
          Actualizado: {new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>

      {filas.length === 0 ? (
        <p className="mt-3 text-sm text-text-muted">No se pudo obtener el snapshot en este momento.</p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-text-muted">
              <th className="py-2 font-normal">Activo</th>
              <th className="py-2 font-normal">Nivel</th>
              <th className="py-2 font-normal">Cambio</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.activo} className="border-b border-border last:border-0">
                <td className="py-2 text-text">{f.activo}</td>
                <td className="py-2 font-data text-text">{f.nivel}</td>
                <td className={`py-2 font-data ${claseColor(f.activo, f.cambio)}`}>{f.cambio}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
