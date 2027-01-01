"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/provider";

export function LocalClock() {
  const locale = useLocale();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="text-xs text-text-muted" suppressHydrationWarning>
      {new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-MX", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(now)}
    </span>
  );
}
