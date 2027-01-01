"use client";

import { useState } from "react";

type Item = { codigo: string; nombre: string; cambia: boolean; nuevo: string; dsr: number | null; aproximado: boolean; placebo: number | null; motivo: string | null };

const STATE: Record<string, string> = { VALIDATED: "Validated", MIXED: "Mixed", REJECTED: "Rejected", INCONCLUSIVE: "Inconclusive" };

/** Re-checks validated strategies under the current rule. The preview writes
 *  nothing; applying asks for confirmation first. */
export function RecheckValidated({ secret }: { secret: string }) {
  const [plan, setPlan] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function call(aplicar?: string[]) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/aqr/control", {
        method: "POST",
        headers: { "x-admin-secret": secret, "Content-Type": "application/json" },
        body: JSON.stringify({ reevaluarValidadas: true, aplicar }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) throw new Error(json?.error || `The API responded ${res.status}.`);
      if (aplicar) {
        setPlan(null);
        setMessage(`Updated: ${json.aplicados.join(", ") || "nothing"}.`);
      } else {
        setPlan(json.plan);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not run the check.");
    } finally {
      setBusy(false);
    }
  }

  const changes = plan?.filter((p) => p.cambia) ?? [];

  return (
    <section className="rounded-xl border border-border bg-surface-2 p-5">
      <h2 className="font-display text-lg font-semibold text-text">Re-check validated strategies</h2>
      <p className="mt-1 text-sm text-text-muted">
        Evaluates every validated strategy again with the corrected deflated Sharpe. The preview changes nothing.
      </p>
      <button type="button" disabled={busy} onClick={() => call()} className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-text hover:border-primary disabled:opacity-50">
        {busy ? "Working…" : "Preview"}
      </button>

      {plan && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-text-muted">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Strategy</th>
                <th className="py-1.5 pr-3 font-medium">Deflated Sharpe</th>
                <th className="py-1.5 pr-3 font-medium">Placebo p</th>
                <th className="py-1.5 font-medium">Result</th>
              </tr>
            </thead>
            <tbody>
              {plan.map((p) => (
                <tr key={p.codigo} className="border-t border-border">
                  <td className="py-1.5 pr-3 font-data text-text" title={p.nombre}>{p.codigo}</td>
                  <td className="py-1.5 pr-3 font-data text-text">{p.dsr === null ? "—" : `${p.aproximado ? "≈" : ""}${p.dsr.toFixed(2)}`}</td>
                  <td className="py-1.5 pr-3 font-data text-text">{p.placebo === null ? "—" : p.placebo.toFixed(3)}</td>
                  <td className={`py-1.5 ${p.cambia ? "text-gold" : "text-text-muted"}`}>
                    {p.cambia ? `Validated → ${STATE[p.nuevo]}` : p.motivo ? "Not enough data, unchanged" : "Stays validated"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-text-muted">≈ approximate: that run did not record what the exact correction needs.</p>
          {changes.length > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const list = changes.map((c) => `${c.codigo} → ${STATE[c.nuevo]}`).join("\n");
                if (window.confirm(`Change the saved state of ${changes.length} strategies?\n\n${list}\n\nEarlier evaluations are kept as history.`)) call(changes.map((c) => c.codigo));
              }}
              className="mt-3 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-bg hover:opacity-90 disabled:opacity-50"
            >
              Apply {changes.length} change{changes.length === 1 ? "" : "s"}
            </button>
          ) : (
            <p className="mt-3 text-sm text-text">Nothing to change.</p>
          )}
        </div>
      )}
      <p aria-live="polite" className="mt-3 text-sm text-text">{message}</p>
    </section>
  );
}
