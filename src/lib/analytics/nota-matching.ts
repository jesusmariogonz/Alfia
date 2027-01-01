import { createAdminClient } from "@/lib/supabase/admin";
import { getUltimoMarketRegimeReport } from "./market-regime";
import type { PulsoReportTipo } from "@/types/database";

/** Series que retrospectivamente le dan seguimiento a un evento de
 *  calendario (Fed, NFP, earnings, etc.) -- en el orden en que se
 *  prefieren cuando varias mencionan el mismo evento. */
const SERIES_CANDIDATAS: { tipo: PulsoReportTipo; href: string; etiqueta: string }[] = [
  { tipo: "weekly_review", href: "/weekly-review", etiqueta: "Weekly Review" },
  { tipo: "economia_semanal", href: "/economia-semanal", etiqueta: "Economía semanal" },
  { tipo: "monthly_review", href: "/monthly-review", etiqueta: "Monthly Review" },
];

function aplanarTexto(contenido: Record<string, unknown>): string {
  return Object.values(contenido)
    .map((v) => {
      if (typeof v === "string") return v;
      if (Array.isArray(v)) return v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ");
      return "";
    })
    .join(" ")
    .toLowerCase();
}

/** Busca la nota que le dio seguimiento a un evento de calendario: la
 *  primera pieza semanal/mensual publicada que cubre esa fecha y cuyo
 *  texto menciona alguna de sus palabras clave, o el Market Regime del
 *  día si ya se publicó. Null si todavía no hay ninguna (el evento es
 *  futuro, o nadie lo mencionó). */
export async function encontrarNotaParaEvento(
  fechaEvento: string,
  claveBusqueda: string[] | undefined,
): Promise<{ href: string; etiqueta: string } | null> {
  if (!claveBusqueda?.length) return null;
  const palabras = claveBusqueda.map((k) => k.toLowerCase());
  const admin = createAdminClient();

  for (const serie of SERIES_CANDIDATAS) {
    const { data } = await admin
      .from("pulso_reports")
      .select("periodo_fin, contenido")
      .eq("tipo", serie.tipo)
      .gte("periodo_fin", fechaEvento)
      .order("periodo_inicio", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!data) continue;
    const texto = aplanarTexto(data.contenido as Record<string, unknown>);
    if (palabras.some((p) => texto.includes(p))) {
      return { href: serie.href, etiqueta: serie.etiqueta };
    }
  }

  const diario = await getUltimoMarketRegimeReport();
  if (diario && diario.report_date >= fechaEvento) {
    const texto = `${diario.que_importo_hoy ?? ""} ${diario.swing ?? ""} ${diario.position ?? ""} ${diario.long_term ?? ""}`.toLowerCase();
    if (palabras.some((p) => texto.includes(p))) {
      return { href: "/", etiqueta: "Market Regime" };
    }
  }

  return null;
}
