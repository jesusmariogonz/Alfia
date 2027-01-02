import type { Metadata } from "next";
import { SmartChart } from "@/components/scan/smart-chart";
import { UNIVERSE } from "@/lib/market-data/universe";

export const metadata: Metadata = {
  title: "Smart Chart — Alfia",
  description: "Intraday chart patterns, explained, with how often each one actually worked.",
};

export default function SmartChartPage() {
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-text">Smart Chart</h1>
      <p className="mt-1 max-w-2xl text-sm text-text-muted">
        Technical patterns found in intraday candles, each explained and compared with what entering at random would have done. Uses no credits.
      </p>
      <div className="card mt-6 p-4">
        <SmartChart symbols={UNIVERSE.map(({ symbol, name }) => ({ symbol, name }))} />
      </div>
    </div>
  );
}
