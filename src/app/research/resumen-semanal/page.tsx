import Link from "next/link";
import { getUltimoResumenSemanal, type ResumenSemanalEtoro } from "@/lib/trading/resumen-semanal";
import { Disclaimer } from "@/components/ui/disclaimer";

function fmtRango(semana: { inicio: string; fin: string }): string {
  const f = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", { day: "numeric", month: "long" });
  };
  const [y] = semana.fin.split("-");
  return `${f(semana.inicio)} to ${f(semana.fin)}, ${y}`;
}

function tone(n: number): string {
  return n >= 0 ? "text-data-up" : "text-data-down";
}

function EtoroResumen({ resumen }: { resumen: ResumenSemanalEtoro }) {
  const r = resumen.resumen;
  return (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-2 gap-4 border-y border-border py-5 sm:grid-cols-4">
        <div>
          <p className="text-xs text-text-muted">Current equity</p>
          <p className="font-data text-lg font-semibold text-text">
            ${r.equity_fin_usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}
          </p>
        </div>
        <div>
          <p className="text-xs text-text-muted">Week P&L</p>
          <p className={`font-data text-lg font-semibold ${tone(r.pnl_semana_usd)}`}>
            {r.pnl_semana_usd >= 0 ? "+" : ""}${r.pnl_semana_usd.toLocaleString("en-US", { maximumFractionDigits: 2 })} ({r.pnl_semana_pct >= 0 ? "+" : ""}{r.pnl_semana_pct}%)
          </p>
        </div>
        <div>
          <p className="text-xs text-text-muted">Return since start</p>
          <p className={`font-data text-lg font-semibold ${tone(r.retorno_desde_inicio_pct)}`}>
            {r.retorno_desde_inicio_pct >= 0 ? "+" : ""}{r.retorno_desde_inicio_pct}%
          </p>
        </div>
        <div>
          <p className="text-xs text-text-muted">Positions</p>
          <p className="font-data text-lg font-semibold text-text">
            {r.posiciones_abiertas} open · {r.posiciones_cerradas} closed
          </p>
        </div>
      </div>

      {resumen.patas.map((pata) => (
        <div key={pata.id}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-medium text-text">{pata.nombre}</h2>
            <span className={`font-data text-sm font-medium ${tone(pata.pnl_semana_usd)}`}>
              {pata.pnl_semana_usd >= 0 ? "+" : ""}${pata.pnl_semana_usd.toLocaleString("en-US", { maximumFractionDigits: 2 })} this week
            </span>
          </div>
          <p className="mt-1 text-xs text-text-muted">
            Status: {pata.estado}{pata.nota_estado ? ` — ${pata.nota_estado}` : ""} · Equity ${pata.equity_usd.toLocaleString("en-US", { maximumFractionDigits: 2 })} · Return since start {pata.retorno_desde_inicio_pct >= 0 ? "+" : ""}{pata.retorno_desde_inicio_pct}%
          </p>

          {pata.posiciones.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-text-muted">
                    <th className="py-2 pr-4 font-medium">Asset</th>
                    <th className="py-2 pr-4 text-right font-medium">Entry</th>
                    <th className="py-2 pr-4 text-right font-medium">Current</th>
                    <th className="py-2 pr-4 text-right font-medium">P&L</th>
                    <th className="py-2 pr-4 text-right font-medium">This week</th>
                    <th className="py-2 text-right font-medium">Stop</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pata.posiciones.map((p) => (
                    <tr key={p.symbol}>
                      <td className="py-2 pr-4">
                        <span className="font-data font-medium text-text">{p.symbol}</span>
                        {p.nueva_esta_semana && <span className="ml-2 text-xs text-gold">new</span>}
                      </td>
                      <td className="py-2 pr-4 text-right font-data text-text-muted">
                        ${p.precio_entrada.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 pr-4 text-right font-data text-text">
                        ${p.precio_actual.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                      </td>
                      <td className={`py-2 pr-4 text-right font-data ${tone(p.pnl_pct)}`}>
                        {p.pnl_pct >= 0 ? "+" : ""}{p.pnl_pct}%
                      </td>
                      <td className={`py-2 pr-4 text-right font-data ${tone(p.pnl_semana_usd)}`}>
                        {p.pnl_semana_usd >= 0 ? "+" : ""}${p.pnl_semana_usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 text-right font-data text-text-muted">
                        {p.stop != null ? `$${p.stop.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default async function ResumenSemanalPage() {
  const ultima = await getUltimoResumenSemanal();

  return (
    <div>
      <p className="text-xs text-text-muted">
        <Link href="/research/technical" className="hover:underline">Technical</Link> · Weekly summary
      </p>

      {!ultima ? (
        <>
          <h1 className="mt-1 font-display text-2xl font-semibold text-text">Weekly trading summary</h1>
          <p className="mt-3 text-sm text-text-muted">No summary published yet.</p>
        </>
      ) : (
        <>
          <h1 className="mt-1 font-display text-2xl font-semibold text-text">
            Weekly trading summary · {fmtRango(ultima.resumen.semana as { inicio: string; fin: string })}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-text-muted">
            What happened last week in the algorithmic trading engine: gain or loss
            per asset. Updated every Friday at the market close, replacing the previous
            summary. This is the trading engine&apos;s account, not an AQR backtest.
          </p>
          <Disclaimer className="mt-3" />

          <div className="mt-6">
            {ultima.resumen.formato === "etoro" ? (
              <EtoroResumen resumen={ultima.resumen as ResumenSemanalEtoro} />
            ) : (
              <pre className="overflow-x-auto rounded-lg bg-surface-2 p-4 text-xs text-text-muted">
                {JSON.stringify(ultima.resumen, null, 2)}
              </pre>
            )}
          </div>
        </>
      )}
    </div>
  );
}
