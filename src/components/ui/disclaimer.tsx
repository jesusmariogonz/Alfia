"use client";

import { useT } from "@/i18n/provider";

export function Disclaimer({ className }: { className?: string }) {
  const t = useT();
  return (
    <p className={`text-xs text-text-muted leading-relaxed ${className ?? ""}`}>
      {t("disclaimer.educativo")}
    </p>
  );
}
