"use client";

import type { MarketSentiment } from "@/lib/analytics/sentiment";
import { useT } from "@/i18n/provider";

function toneFor(score: number): { text: string; bar: string } {
  if (score < 45) return { text: "text-data-down", bar: "bg-data-down" };
  if (score <= 55) return { text: "text-gold", bar: "bg-gold" };
  return { text: "text-data-up", bar: "bg-data-up" };
}

export function MarketSentimentBanner({ sentiment }: { sentiment: MarketSentiment }) {
  const t = useT();
  const tone = toneFor(sentiment.score);

  return (
    <div className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs text-text-muted">{t("sentiment.label")}</p>
          <p className={`mt-1 font-display text-2xl font-semibold ${tone.text}`}>
            {t(`sentimentLabel.${sentiment.label}`)}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className={`font-data text-3xl font-semibold ${tone.text}`}>
            {sentiment.score}
          </span>
          <div className="h-1.5 w-40 overflow-hidden rounded-full bg-surface-2">
            <div className={`h-full ${tone.bar}`} style={{ width: `${sentiment.score}%` }} />
          </div>
        </div>
      </div>
      <p className="mt-3 max-w-full text-sm text-text-muted [overflow-wrap:anywhere]">{sentiment.summary}</p>
    </div>
  );
}
