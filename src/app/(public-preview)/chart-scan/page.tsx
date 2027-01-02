import type { Metadata } from "next";
import { ChartScan } from "@/components/scan/chart-scan";
import { UNIVERSE } from "@/lib/market-data/universe";

export const metadata: Metadata = {
  title: "Chart Scan — Alfia",
  description: "Intraday chart patterns, explained, with how often each one actually worked.",
};

export default function ChartScanPage() {
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-text">Chart Scan</h1>
      <p className="mt-1 max-w-2xl text-sm text-text-muted">
        Technical patterns found in intraday candles, each explained and compared with what entering at random would have done. These are fixed rules: they have not been validated as research hypotheses. Uses no credits.
      </p>
      <div className="mt-6">
        <ChartScan symbols={UNIVERSE.map(({ symbol, name }) => ({ symbol, name }))} />
      </div>
    </div>
  );
}
