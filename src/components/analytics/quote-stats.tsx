import { getServerLocale } from "@/i18n/server";
import type { Candle } from "@/lib/market-data";

const enLocale = "en-US";

function fmt(n: number) {
  return `$${n.toLocaleString(enLocale, { maximumFractionDigits: 2 })}`;
}

function fmtVolume(n: number) {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString(enLocale);
}

/** Estadísticas estilo Yahoo Finance: cierre anterior, apertura, rangos, volumen. */
export async function QuoteStats({ closes }: { closes: Candle[] }) {
  const en = (await getServerLocale()) === "en";
  const l = (es: string, ingles: string) => (en ? ingles : es);
  const last = closes[closes.length - 1];
  const prev = closes[closes.length - 2];
  const yearWindow = closes.slice(-252);
  const yearLow = Math.min(...yearWindow.map((c) => c.low));
  const yearHigh = Math.max(...yearWindow.map((c) => c.high));
  const avgVolumeWindow = closes.slice(-30);
  const avgVolume =
    avgVolumeWindow.reduce((sum, c) => sum + c.volume, 0) / avgVolumeWindow.length;

  const items = [
    { label: l("Cierre anterior", "Previous close"), value: fmt(prev.close) },
    { label: l("Apertura", "Open"), value: fmt(last.open) },
    { label: l("Rango del día", "Day range"), value: `${fmt(last.low)} - ${fmt(last.high)}` },
    { label: l("Rango de 52 semanas", "52-week range"), value: `${fmt(yearLow)} - ${fmt(yearHigh)}` },
    { label: l("Volumen", "Volume"), value: fmtVolume(last.volume) },
    { label: l("Volumen promedio", "Average volume"), value: fmtVolume(avgVolume) },
  ];

  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-3 p-5 min-[480px]:grid-cols-2 sm:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className="flex items-center justify-between gap-3 border-b border-border pb-2 sm:border-none sm:pb-0">
          <p className="text-xs text-text-muted">{item.label}</p>
          <p className="font-data text-sm font-medium text-text">{item.value}</p>
        </div>
      ))}
    </div>
  );
}
