"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function AqrControlButtons({ pausado }: { pausado: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: "pause" | "resume" | "trigger") {
    setLoading(action);
    setError(null);
    try {
      const res = await fetch("/api/admin/aqr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "No se pudo completar la acción.");
        return;
      }
      router.refresh();
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        {pausado ? (
          <Button onClick={() => run("resume")} disabled={loading !== null}>
            {loading === "resume" ? "Reanudando…" : "Reanudar AQR"}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => run("pause")} disabled={loading !== null}>
            {loading === "pause" ? "Pausando…" : "Pausar AQR"}
          </Button>
        )}
        <Button variant="secondary" onClick={() => run("trigger")} disabled={loading !== null}>
          {loading === "trigger" ? "Disparando ciclo…" : "Disparar ciclo ahora"}
        </Button>
      </div>
      {error && <p className="text-xs text-data-down">{error}</p>}
    </div>
  );
}
