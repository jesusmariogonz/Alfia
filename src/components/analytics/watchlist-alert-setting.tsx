"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { InfoModal } from "@/components/ui/info-modal";

export function WatchlistAlertSetting({
  symbol,
  initialThresholdPct,
  triggered,
}: {
  symbol: string;
  initialThresholdPct: number | null;
  triggered: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialThresholdPct ? String(initialThresholdPct) : "");
  const [loading, setLoading] = useState(false);

  async function save() {
    const pct = value.trim() === "" ? null : Number(value);
    if (pct !== null && (!Number.isFinite(pct) || pct <= 0)) return;
    setLoading(true);
    try {
      await fetch("/api/watchlist", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, alertThresholdPct: pct }),
      });
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      {triggered && (
        <span className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[10px] font-medium text-gold">
          Movimiento
        </span>
      )}
      <input
        type="number"
        min={0.5}
        step="0.5"
        placeholder="Umbral %"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        disabled={loading}
        className="w-20 rounded-lg border border-border bg-surface-2 px-2 py-1 text-xs text-text focus:border-green-bright focus:outline-none"
      />
      <InfoModal title="Watchlist alerts" label="?">
        Type a % and leave the field to save it. When the price moves that % or more (up or down) from when you saved the threshold, the row is marked &ldquo;Movement&rdquo;. For now it is a visual notice inside the app: no email or push notification yet.
      </InfoModal>
    </div>
  );
}
