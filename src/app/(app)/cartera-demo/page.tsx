import { createClient } from "@/lib/supabase/server";
import { UNIVERSE, getCloses, getQuote } from "@/lib/market-data";
import { DemoPositionForm } from "@/components/portfolio/demo-position-form";
import { CloseDemoPositionButton } from "@/components/portfolio/close-demo-position-button";
import { Disclaimer } from "@/components/ui/disclaimer";
import type { DemoPosition } from "@/types/database";

export default async function CarteraDemoPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: positions } = await supabase
    .from("demo_positions")
    .select("*")
    .eq("user_id", user!.id)
    .order("created_at", { ascending: false })
    .returns<DemoPosition[]>();

  const open = (positions ?? []).filter((p) => p.status === "abierta");
  const closed = (positions ?? []).filter((p) => p.status === "cerrada");

  // Live quotes only for what is held: one per listed asset would pass the quote
  // provider's per-minute limit. The form previews the rest with the last close.
  const held = new Set(open.map((p) => p.symbol));
  const quotesEntries = await Promise.all(
    UNIVERSE.map(async (a) => {
      const price = held.has(a.symbol) ? (await getQuote(a.symbol))?.price : (await getCloses(a.symbol))?.at(-1)?.close;
      return [a.symbol, price ?? 0] as const;
    }),
  );
  const quotes = Object.fromEntries(quotesEntries);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-semibold text-text">Demo portfolio</h1>
        <p className="mt-1 text-sm text-text-muted">
          Practice with simulated money, risking nothing real. Entry prices and tracking use real market data.
        </p>
      </div>

      <div className="border-y border-border">
        <DemoPositionForm assets={UNIVERSE} quotes={quotes} />
      </div>

      <section>
        <h2 className="font-display text-lg font-medium text-text">Posiciones abiertas</h2>
        {open.length === 0 ? (
          <p className="mt-3 text-sm text-text-muted">You have no open demo positions yet.</p>
        ) : (
          <>
          <div className="mt-4 flex flex-col divide-y divide-border border-y border-border sm:hidden">
            {open.map((p) => {
              const currentPrice = quotes[p.symbol] ?? p.entry_price;
              const pnl = (currentPrice - p.entry_price) * p.shares;
              const pnlPct = p.entry_price > 0 ? (currentPrice / p.entry_price - 1) * 100 : 0;
              const up = pnl >= 0;
              return (
                <div key={p.id} className="py-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-data font-medium text-text">{p.symbol}</p>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${up ? "bg-data-up/10 text-data-up" : "bg-data-down/10 text-data-down"}`}>
                      {up ? "▲" : "▼"} {up ? "+" : ""}{pnlPct.toFixed(1)}%
                    </span>
                  </div>
                  <p className={`mt-1 font-data text-lg font-semibold ${up ? "text-data-up" : "text-data-down"}`}>
                    {up ? "+" : ""}${pnl.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                  </p>
                  <p className="mt-1 text-xs text-text-muted">
                    Entry ${p.entry_price.toLocaleString("en-US", { maximumFractionDigits: 2 })} → now $
                    {currentPrice.toLocaleString("en-US", { maximumFractionDigits: 2 })} · {p.shares.toLocaleString("en-US", { maximumFractionDigits: 4 })} shares
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <CloseDemoPositionButton id={p.id} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-text-muted">
                  <th className="px-5 py-3 font-medium">Asset</th>
                  <th className="px-5 py-3 font-medium text-right">Entry</th>
                  <th className="px-5 py-3 font-medium text-right">Actual</th>
                  <th className="px-5 py-3 font-medium text-right">Acciones</th>
                  <th className="px-5 py-3 font-medium text-right">Demo amount</th>
                  <th className="px-5 py-3 font-medium text-right">P&amp;L</th>
                  <th className="px-5 py-3 font-medium text-right">Stop / Take</th>
                  <th className="px-5 py-3 font-medium text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {open.map((p) => {
                  const currentPrice = quotes[p.symbol] ?? p.entry_price;
                  const pnl = (currentPrice - p.entry_price) * p.shares;
                  const pnlPct = p.entry_price > 0 ? (currentPrice / p.entry_price - 1) * 100 : 0;
                  const hitStop = p.stop_loss_price !== null && currentPrice <= p.stop_loss_price;
                  const hitTake = p.take_profit_price !== null && currentPrice >= p.take_profit_price;
                  return (
                    <tr key={p.id} className="hover:bg-surface-2">
                      <td className="px-5 py-3 font-data font-medium text-text">{p.symbol}</td>
                      <td className="px-5 py-3 text-right font-data text-text-muted">
                        ${p.entry_price.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-5 py-3 text-right font-data text-text">
                        ${currentPrice.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-5 py-3 text-right font-data text-text-muted">
                        {p.shares.toLocaleString("en-US", { maximumFractionDigits: 4 })}
                      </td>
                      <td className="px-5 py-3 text-right font-data text-text-muted">
                        ${p.demo_amount_usd.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                      </td>
                      <td className={`px-5 py-3 text-right font-data ${pnl >= 0 ? "text-data-up" : "text-data-down"}`}>
                        {pnl >= 0 ? "+" : ""}${pnl.toLocaleString("en-US", { maximumFractionDigits: 0 })} ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(1)}%)
                      </td>
                      <td className="px-5 py-3 text-right text-xs">
                        {p.stop_loss_price && (
                          <p className={hitStop ? "font-medium text-data-down" : "text-text-muted"}>
                            SL ${p.stop_loss_price.toLocaleString("en-US", { maximumFractionDigits: 2 })}{hitStop ? " · hit" : ""}
                          </p>
                        )}
                        {p.take_profit_price && (
                          <p className={hitTake ? "font-medium text-data-up" : "text-text-muted"}>
                            TP ${p.take_profit_price.toLocaleString("en-US", { maximumFractionDigits: 2 })}{hitTake ? " · hit" : ""}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <CloseDemoPositionButton id={p.id} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {closed.length > 0 && (
        <section>
          <h2 className="font-display text-lg font-medium text-text">Historial cerrado</h2>
          <div className="mt-4 flex flex-col divide-y divide-border">
            {closed.map((p) => {
              const closePrice = p.closed_price ?? p.entry_price;
              const pnl = (closePrice - p.entry_price) * p.shares;
              return (
                <div key={p.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="font-data text-text">
                    {p.symbol} · ${p.entry_price.toLocaleString("en-US")} → ${closePrice.toLocaleString("en-US")}
                  </span>
                  <span className={`font-data ${pnl >= 0 ? "text-data-up" : "text-data-down"}`}>
                    {pnl >= 0 ? "+" : ""}${pnl.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <Disclaimer />
    </div>
  );
}
