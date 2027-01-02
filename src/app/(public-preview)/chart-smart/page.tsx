import type { Metadata } from "next";
import { ChartSmart } from "@/components/scan/chart-smart";
import { UNIVERSE } from "@/lib/market-data/universe";

export const metadata: Metadata = {
  title: "Chart Smart — Alfia",
  description: "Intraday chart patterns, explained, with how often each one actually worked.",
};

export default function ChartSmartPage() {
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-text">Chart Smart</h1>
      <p className="mt-1 max-w-2xl text-sm text-text-muted">
        Technical patterns found in intraday candles, each explained and compared with what entering at random would have done. Uses no credits.
      </p>
      <div className="card mt-6 p-4">
        <ChartSmart symbols={UNIVERSE.map(({ symbol, name }) => ({ symbol, name }))} />
      </div>
    </div>
  );
}
