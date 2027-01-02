"use client";

import { useLocale } from "@/i18n/provider";
import { useState } from "react";
import { InfoModal } from "@/components/ui/info-modal";

export function PositionSizeCalculator({ currentPrice }: { currentPrice: number }) {
  const en = useLocale() === "en";
  const l = (es: string, ingles: string) => (en ? ingles : es);
  const [capital, setCapital] = useState(10000);
  const [riskPct, setRiskPct] = useState(1);
  const [entry, setEntry] = useState(currentPrice);
  const [stop, setStop] = useState(Number((currentPrice * 0.95).toFixed(2)));

  const riskAmount = capital * (riskPct / 100);
  const perShareRisk = Math.abs(entry - stop);
  const shares = perShareRisk > 0 ? Math.floor(riskAmount / perShareRisk) : 0;
  const positionValue = shares * entry;
  const pctOfCapital = capital > 0 ? (positionValue / capital) * 100 : 0;
  const invalid = entry === stop;

  return (
    <div className="p-5">
      <div className="flex items-center gap-2">
        <p className="text-sm font-medium text-text">{l("Calculadora de posición", "Position calculator")}</p>
        <InfoModal title={l("¿Cómo se calcula?", "How is it calculated?")}>
          {l("Define cuántas acciones comprar para arriesgar solo un % fijo de tu capital si el precio llega a tu stop-loss. Fórmula: acciones = (capital × % de riesgo) ÷ |precio de entrada − precio de stop|. No considera comisiones ni slippage.", "How many shares to buy so you risk only a fixed % of capital if price hits your stop. shares = (capital × risk %) ÷ |entry − stop|. Ignores fees and slippage.")}
        </InfoModal>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-muted">{l("Capital total ($)", "Total capital ($)")}</span>
          <input
            type="number"
            value={capital}
            onChange={(e) => setCapital(Number(e.target.value))}
            className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text focus:border-green-bright focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-muted">{l("% de riesgo por operación", "% risk per trade")}</span>
          <input
            type="number"
            step="0.1"
            value={riskPct}
            onChange={(e) => setRiskPct(Number(e.target.value))}
            className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text focus:border-green-bright focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-muted">{l("Precio de entrada ($)", "Entry price ($)")}</span>
          <input
            type="number"
            step="0.01"
            value={entry}
            onChange={(e) => setEntry(Number(e.target.value))}
            className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text focus:border-green-bright focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-text-muted">{l("Precio de stop-loss ($)", "Stop-loss price ($)")}</span>
          <input
            type="number"
            step="0.01"
            value={stop}
            onChange={(e) => setStop(Number(e.target.value))}
            className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text focus:border-green-bright focus:outline-none"
          />
        </label>
      </div>

      {invalid ? (
        <p className="mt-4 text-xs text-data-down">
          {l("El precio de entrada y el de stop-loss no pueden ser iguales.", "Entry and stop-loss prices cannot be equal.")}
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-border pt-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-text-muted">{l("Acciones a comprar", "Shares to buy")}</p>
            <p className="mt-1 font-data text-lg font-semibold text-text">{shares.toLocaleString("en-US")}</p>
          </div>
          <div>
            <p className="text-xs text-text-muted">{l("Monto en riesgo", "Amount at risk")}</p>
            <p className="mt-1 font-data text-lg font-semibold text-data-down">
              ${riskAmount.toLocaleString("en-US", { maximumFractionDigits: 0 })}
            </p>
          </div>
          <div>
            <p className="text-xs text-text-muted">{l("Valor de la posición", "Position value")}</p>
            <p className="mt-1 font-data text-lg font-semibold text-text">
              ${positionValue.toLocaleString("en-US", { maximumFractionDigits: 0 })}
            </p>
          </div>
          <div>
            <p className="text-xs text-text-muted">{l("% del capital", "% of capital")}</p>
            <p className="mt-1 font-data text-lg font-semibold text-text">{pctOfCapital.toFixed(1)}%</p>
          </div>
        </div>
      )}
    </div>
  );
}
