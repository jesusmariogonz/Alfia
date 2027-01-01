import Link from "next/link";
import { getUltimoMarketRegimeReport } from "@/lib/analytics/market-regime";
import { getUltimoPulsoReport } from "@/lib/analytics/pulso-reports";
import { proximaCorrida, formatProximaCorrida, type PulsoTipoSchedule } from "@/lib/analytics/pulso-schedule";
import type { PulsoReportTipo } from "@/types/database";

type TarjetaDef = {
  scheduleTipo: PulsoTipoSchedule;
  etiqueta: string;
  cuando: string;
  href: string;
  reporteTipo?: PulsoReportTipo;
};

const TARJETAS: TarjetaDef[] = [
  { scheduleTipo: "market_regime", etiqueta: "Daily", cuando: "Lun-Vie · 7:24", href: "/" },
  { scheduleTipo: "weekly_review", etiqueta: "Weekly Review", cuando: "Viernes · 16:00", href: "/weekly-review", reporteTipo: "weekly_review" },
  { scheduleTipo: "weekly_outlook", etiqueta: "Weekly Outlook", cuando: "Domingo · 12:00", href: "/weekly-outlook", reporteTipo: "weekly_outlook" },
  { scheduleTipo: "monthly_review", etiqueta: "Monthly Review", cuando: "Día 1 de mes · 7:00", href: "/monthly-review", reporteTipo: "monthly_review" },
  { scheduleTipo: "economia_semanal", etiqueta: "Economía semanal", cuando: "Viernes · 13:45", href: "/economia-semanal", reporteTipo: "economia_semanal" },
  { scheduleTipo: "lo_que_se_espera", etiqueta: "Lo que se espera", cuando: "Domingo · 18:00", href: "/lo-que-se-espera", reporteTipo: "lo_que_se_espera" },
];

function tituloDe(tipo: PulsoTipoSchedule, contenido: Record<string, unknown> | null): string {
  if (!contenido) return "";
  const r = contenido as Record<string, string>;
  if (tipo === "lo_que_se_espera") return r.bajada ?? "";
  return r.resumen ?? "";
}

async function Tarjeta({ def }: { def: TarjetaDef }) {
  const proxima = formatProximaCorrida(proximaCorrida(def.scheduleTipo));

  let fecha: string | null = null;
  let titulo = "";
  if (def.scheduleTipo === "market_regime") {
    const report = await getUltimoMarketRegimeReport();
    if (report) {
      fecha = report.report_date;
      titulo = report.que_importo_hoy.split("\n")[0]?.slice(0, 140) ?? "";
    }
  } else if (def.reporteTipo) {
    const report = await getUltimoPulsoReport(def.reporteTipo);
    if (report) {
      fecha = report.periodo_inicio;
      titulo = tituloDe(def.scheduleTipo, report.contenido as Record<string, unknown>).slice(0, 140);
    }
  }

  if (!fecha) {
    return (
      <div className="flex flex-col gap-1 rounded-lg border border-border p-4">
        <span className="text-xs font-medium uppercase tracking-wide text-gold">{def.etiqueta}</span>
        <span className="text-xs text-text-muted">{def.cuando}</span>
        <span className="mt-1 text-sm text-text-muted">Próximamente</span>
        <span className="mt-auto pt-2 text-[11px] text-text-muted">Próxima: {proxima}</span>
      </div>
    );
  }

  return (
    <Link href={def.href} className="flex flex-col gap-1 rounded-lg border border-border p-4 transition-colors hover:bg-surface-2">
      <span className="text-xs font-medium uppercase tracking-wide text-gold">{def.etiqueta}</span>
      <span className="text-xs text-text-muted">{def.cuando}</span>
      {titulo && <p className="mt-1 text-sm leading-snug text-text">{titulo}</p>}
      <span className="text-[11px] text-text-muted">
        {new Date(`${fecha}T00:00:00Z`).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}
      </span>
      <span className="mt-auto pt-2 text-[11px] text-text-muted">Próxima: {proxima}</span>
    </Link>
  );
}

export async function PulsoCards() {
  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-medium text-text">Pulso de mercado</h2>
        <Link href="/notas" className="text-xs font-medium text-green-bright hover:underline">
          Ver todas las notas →
        </Link>
      </div>
      <p className="mt-1 text-sm text-text-muted">Qué pasó. Qué cambió. Qué importa.</p>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TARJETAS.map((def) => (
          <Tarjeta key={def.scheduleTipo} def={def} />
        ))}
      </div>
    </section>
  );
}
