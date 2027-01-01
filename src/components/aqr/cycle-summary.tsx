import Link from "next/link";
import { criteriaOf, universeLabel, type Metrics } from "@/lib/aqr/ui/model";
import { num, signed, pct } from "@/lib/aqr/ui/format";

export type Summary = {
  hipotesis: { codigo: string; nombre: string; estado: string; universo: string | null } | null;
  config: { universo?: unknown; frecuencia?: string } | null;
  metricas: Metrics | null;
  evaluacion: { estado: string; perfil: string; parametros: Record<string, number> } | null;
  errorComputo: string | null;
  decision: { siguiente_paso: string; razon: string } | null;
  computoPendiente?: boolean;
};

const VERDICT: Record<string, { label: string; meaning: string; next: string; tone: string }> = {
  PASS: { label: "Passed", meaning: "It passed this first filter. A candidate, not a proven edge.", next: "Check it against the stricter validation profile before trusting it.", tone: "text-data-up" },
  FAIL: { label: "Rejected", meaning: "It did not hold up. Not worth using.", next: "Drop this version and test a different idea.", tone: "text-data-down" },
  CONDITIONAL: { label: "Mixed", meaning: "Some checks passed and some failed. Not a validated edge.", next: "Look at the failed checks before spending more on it.", tone: "text-gold" },
  INSUFFICIENT_DATA: { label: "Inconclusive", meaning: "There was not enough data to judge it.", next: "It needs a longer history or more assets.", tone: "text-text-muted" },
};

const FREQUENCY: Record<string, string> = { horaria: "hourly", diaria: "daily", semanal: "weekly", quincenal: "every two weeks", mensual: "monthly", trimestral: "quarterly" };

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-border pt-3">
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">{title}</h4>
      <div className="mt-1 text-sm leading-relaxed text-text">{children}</div>
    </div>
  );
}

/** What the last cycle did, in the order a person asks: how it ended, what was
 *  tested, why, what to do, and what the engine decided. */
export function CycleSummary({ data }: { data: Summary }) {
  const { hipotesis: h, metricas: m, evaluacion: ev, decision } = data;
  const verdict = ev && m ? VERDICT[ev.estado] : null;
  const failed = ev && m ? criteriaOf(m, ev.parametros).filter((c) => c.decisive && c.pass === false) : [];
  const universe = Array.isArray(data.config?.universo) ? (data.config.universo as string[]) : [];
  const frequency = FREQUENCY[String(data.config?.frecuencia ?? "").toLowerCase()];

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div>
        <p className={`font-display text-2xl font-semibold ${verdict?.tone ?? "text-gold"}`}>
          {verdict?.label ?? (data.computoPendiente ? "Still computing" : h ? "No result" : "Nothing was tested")}
        </p>
        <p className="mt-1 text-sm text-text">
          {verdict?.meaning ??
            (data.computoPendiente
              ? "The backtest is still running on Modal. The result will appear here on its own."
              : data.errorComputo
              ? "The backtest did not run because of a technical failure. It says nothing about the idea."
              : h
                ? "The backtest produced no measurements, so there is no verdict on the idea."
                : "This cycle did not run a backtest.")}
        </p>
      </div>

      {h && (
        <Block title="Strategy tested">
          <Link href={`/research/lab/${h.codigo}`} className="font-medium text-primary hover:underline">
            {h.codigo}
          </Link>{" "}
          {h.nombre}
          <span className="mt-1 block text-xs text-text-muted">
            {universeLabel({ universe, universeText: h.universo ?? "" }, 6)}
            {frequency ? ` · ${frequency}` : ""}
          </span>
          {m && (
            <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
              {[
                ["Sharpe", num(m.sharpe_sin_ajustar)],
                ["vs buy & hold", signed(m.referencia?.exceso_sharpe)],
                ["Worst drop", pct(m.max_drawdown)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-md border border-border px-1 py-1.5">
                  <dt className="text-[11px] text-text-muted">{label}</dt>
                  <dd className="font-data text-sm text-text">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </Block>
      )}

      {failed.length > 0 && (
        <Block title="Why">
          <ul className="flex flex-col gap-1">
            {failed.map((c) => (
              <li key={c.label}>
                <span className="text-data-down">✕</span> {c.label}: <span className="font-data">{c.value}</span>
                <span className="text-xs text-text-muted"> (needs {c.threshold})</span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {verdict && <Block title="Suggested">{verdict.next}</Block>}

      <Block title="What Decide says">
        {decision ? (
          <>
            {decision.siguiente_paso}
            <details className="mt-1">
              <summary className="cursor-pointer text-xs font-medium text-primary">Its reasoning</summary>
              <p className="mt-1 text-xs leading-relaxed text-text-muted">{decision.razon}</p>
            </details>
          </>
        ) : (
          <span className="text-text-muted">No decision was recorded in this cycle.</span>
        )}
      </Block>
    </div>
  );
}
