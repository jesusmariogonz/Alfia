/**
 * Trae el resumen semanal de trading más reciente, publicado como un
 * JSON en jesus-site (lib/resumen-semanal/<YYYY-MM-DD>.json) — solo se
 * conserva la última semana ahí, así que se lista el directorio y se
 * toma el archivo más nuevo. Repo público: no requiere autenticación.
 */

const REPO = "jesusmariogonz/jesus-site";
const DIR = "lib/resumen-semanal";

type PosicionResumen = {
  symbol: string;
  nombre: string;
  invertido_usd: number;
  precio_entrada: number;
  precio_actual: number;
  pnl_usd: number;
  pnl_pct: number;
  pnl_semana_usd: number;
  stop: number | null;
  distancia_stop_pct: number | null;
  nueva_esta_semana: boolean;
};

type Pata = {
  id: string;
  nombre: string;
  estado: string;
  nota_estado: string | null;
  equity_inicio_semana_usd: number;
  equity_usd: number;
  pnl_semana_usd: number;
  pnl_semana_pct: number;
  retorno_desde_inicio_pct: number;
  cash_usd: number;
  invertido_usd: number;
  posiciones: PosicionResumen[];
};

export type ResumenSemanalEtoro = {
  formato: "etoro";
  generado: string;
  semana: { inicio: string; fin: string };
  cuenta: string;
  resumen: {
    capital_inicial_usd: number;
    equity_inicio_semana_usd: number;
    equity_fin_usd: number;
    pnl_semana_usd: number;
    pnl_semana_pct: number;
    retorno_desde_inicio_pct: number;
    posiciones_abiertas: number;
    posiciones_cerradas: number;
  };
  patas: Pata[];
};

export type ResumenSemanal = ResumenSemanalEtoro | (Record<string, unknown> & { formato: string });

export async function getUltimoResumenSemanal(): Promise<{ slug: string; resumen: ResumenSemanal } | null> {
  try {
    const listRes = await fetch(
      `https://api.github.com/repos/${REPO}/contents/${DIR}`,
      { headers: { Accept: "application/vnd.github+json" }, next: { revalidate: 3600 } },
    );
    if (!listRes.ok) return null;
    const files: { name: string; download_url: string }[] = await listRes.json();
    const archivo = files
      .map((f) => ({ ...f, slug: f.name.match(/^(\d{4}-\d{2}-\d{2})\.json$/)?.[1] }))
      .filter((f) => f.slug)
      .sort((a, b) => (a.slug! > b.slug! ? -1 : 1))[0];
    if (!archivo) return null;

    const jsonRes = await fetch(archivo.download_url, { next: { revalidate: 3600 } });
    if (!jsonRes.ok) return null;
    const resumen = await jsonRes.json();
    return { slug: archivo.slug!, resumen };
  } catch {
    return null;
  }
}
