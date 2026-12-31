import { fetchDailyCandles } from "@/lib/mercados/finnhub";

export type FilaSnapshot = { activo: string; nivel: string; cambio: string };

const ACTIVOS_SNAPSHOT: { activo: string; symbol: string; formato: "indice" | "decimal" | "fx" | "yield" | "dolar" }[] = [
  { activo: "S&P 500", symbol: "^GSPC", formato: "indice" },
  { activo: "Nasdaq Composite", symbol: "^IXIC", formato: "indice" },
  { activo: "Dow Jones", symbol: "^DJI", formato: "indice" },
  { activo: "Russell 2000", symbol: "^RUT", formato: "indice" },
  { activo: "VIX", symbol: "^VIX", formato: "decimal" },
  { activo: "S&P/BMV IPC", symbol: "^MXX", formato: "indice" },
  { activo: "USD/MXN", symbol: "MXN=X", formato: "fx" },
  { activo: "US 10Y", symbol: "^TNX", formato: "yield" },
  { activo: "WTI", symbol: "CL=F", formato: "dolar" },
];

function formatearNivel(valor: number, formato: string): string {
  if (formato === "indice") {
    return valor.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (formato === "yield") return `${valor.toFixed(3)}%`;
  return valor.toFixed(2);
}

/** Activos donde "bajar" es la lectura favorable (VIX, USD/MXN). */
const INVERTIDOS = [/\bvix\b/i, /usd\s*\/?\s*mxn/i];

export function esInvertido(activo: string): boolean {
  return INVERTIDOS.some((re) => re.test(activo));
}

/** Trae el último cierre real + % de cambio vs. el cierre anterior de
 *  cada índice/activo del Market Snapshot, directo de Yahoo Finance
 *  (mismo endpoint ya usado por el screener) -- nunca inventa: si Yahoo
 *  no responde para un símbolo, esa fila se omite. */
export async function fetchMarketSnapshot(): Promise<FilaSnapshot[]> {
  const resultados = await Promise.all(
    ACTIVOS_SNAPSHOT.map(async ({ activo, symbol, formato }) => {
      const velas = await fetchDailyCandles(symbol, 5);
      if (!velas || velas.length < 2) return null;

      const ultima = velas[velas.length - 1];
      const anterior = velas[velas.length - 2];
      const cambioPct = ((ultima.close - anterior.close) / anterior.close) * 100;

      return {
        activo,
        nivel: formatearNivel(ultima.close, formato),
        cambio: `${cambioPct >= 0 ? "+" : ""}${cambioPct.toFixed(2)}%`,
      };
    })
  );
  return resultados.filter((r): r is FilaSnapshot => r !== null);
}
