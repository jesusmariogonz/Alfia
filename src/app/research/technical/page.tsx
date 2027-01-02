import Link from "next/link";
import { enDeep } from "@/lib/i18n/aqr-en";
import { createClient } from "@/lib/supabase/server";
import { isOwner } from "@/lib/aqr/owner";
import { contarSesionesPorEstado, getConsumoMes, listBitacora } from "@/lib/aqr/db";
import { PERFILES } from "@/lib/aqr/engine/policyEngine";
import { GLOSSARY, PROFILE_HELP } from "@/lib/aqr/ui/glossary";
import { dateTime } from "@/lib/aqr/ui/format";
import { PageHeader, SectionTitle } from "@/components/aqr/ui";

const TOOLS = [
  { href: "/research/control", title: "Control Center", text: "Pause or resume, run a research cycle, submit an idea. Needs the control key." },
  { href: "/research/modelos", title: "Model Intelligence", text: "The lab's own models, training runs and statistical memory." },
  { href: "/research/explorador", title: "Source Explorer", text: "Papers, repositories and datasets consulted during discovery." },
  { href: "/research/conocimiento", title: "Knowledge Base", text: "Decisions and lessons recorded, including failures." },
  { href: "/research/papers", title: "Papers", text: "Method analyses written from the lab's own history." },
  { href: "/research/bitacora", title: "Decision log (ADR)", text: "Design decisions of the algorithmic trading engine." },
  { href: "/research/paper-trading", title: "Paper Trading", text: "Demo-account deployments and their proposals." },
  { href: "/research/resumen-semanal", title: "Weekly trading summary", text: "Last week of the trading engine's account." },
];

type Profile = {
  nombre: string;
  dsr_umbral: number;
  placebo_p_valor_umbral: number;
  walkforward_consistencia_minima: number;
  min_profit_factor: number;
  min_trades: number;
  reproducciones_oos_minimas?: number;
};

export default async function TechnicalPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const owner = isOwner(user?.email);
  // Session logs and spend are only loaded for the owner.
  const logs = owner
    ? await Promise.all([listBitacora(40), contarSesionesPorEstado(), getConsumoMes()]).catch(() => null)
    : null;
  const profiles = Object.values(PERFILES) as unknown as Profile[];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Technical" intro="The full depth of the lab: tools, validation rules, definitions and execution history." />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TOOLS.map((t) => (
          <Link key={t.href} href={t.href} className="panel p-4">
            <span className="block font-display text-sm font-semibold text-text">{t.title}</span>
            <span className="mt-1 block text-xs leading-relaxed text-text-muted">{t.text}</span>
          </Link>
        ))}
      </div>

      <section className="panel overflow-x-auto p-5">
        <SectionTitle hint="Fixed in code. An experiment cannot set or loosen its own thresholds.">Validation rules</SectionTitle>
        <table className="w-full text-right text-[11px] sm:text-xs">
          <thead className="text-text-muted">
            <tr>
              <th className="py-2 text-left font-medium">Criterion</th>
              {profiles.map((p) => (
                <th key={p.nombre} className="px-1 font-medium sm:px-3" title={PROFILE_HELP[p.nombre]}>
                  {p.nombre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-data text-text">
            {(
              [
                ["Deflated Sharpe, at least", (p: Profile) => p.dsr_umbral],
                ["Placebo p-value, at most", (p: Profile) => p.placebo_p_valor_umbral],
                ["Walk-forward consistency, at least", (p: Profile) => `${Math.round(p.walkforward_consistencia_minima * 100)}%`],
                ["Profit factor, at least", (p: Profile) => p.min_profit_factor],
                ["Trades (informative only)", (p: Profile) => p.min_trades],
                ["Out-of-sample reproductions", (p: Profile) => p.reproducciones_oos_minimas ?? "—"],
              ] as const
            ).map(([label, get]) => (
              <tr key={label} className="border-t border-border">
                <th className="py-2 text-left font-body font-normal text-text-muted">{label}</th>
                {profiles.map((p) => (
                  <td key={p.nombre} className="px-1 sm:px-3">
                    {get(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-text-muted">
          A result is rejected if the effect points the wrong way, or if it fails both the deflated Sharpe and the placebo test. It is validated only
          if every decisive criterion passes, and mixed otherwise.
        </p>
      </section>

      <section className="panel p-5">
        <SectionTitle>Definitions</SectionTitle>
        <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
          {Object.values(GLOSSARY).map((g) => (
            <div key={g.label}>
              <dt className="text-xs font-semibold text-text">{g.label}</dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-text-muted">{g.help}</dd>
            </div>
          ))}
        </dl>
      </section>

      {logs && (
        <section className="panel p-5">
          <SectionTitle hint="Only you see this.">Execution log</SectionTitle>
          <p className="text-xs text-text-muted">
            Sessions: {Object.entries(logs[1]).map(([k, n]) => `${k} ${n}`).join(" · ")} · Spend this month ${logs[2].toFixed(2)}
          </p>
          <ul className="mt-3 max-h-[28rem] divide-y divide-border overflow-auto">
            {enDeep(logs[0] as unknown as { tipo: string; id: number; cuando: Date; titulo: string; detalle: string | null }[]).map((row) => (
                <li key={`${row.tipo}${row.id}`} className="py-2 text-xs">
                  <span className="text-text-muted">{dateTime(row.cuando)}</span> <span className="text-text">{row.titulo}</span>
                  {row.detalle && <span className="mt-0.5 line-clamp-3 block text-text-muted">{row.detalle}</span>}
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}
