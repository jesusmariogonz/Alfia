"use client";

import { useLocale, useSetLocale, useT } from "@/i18n/provider";

export function LanguageSwitcher() {
  const locale = useLocale();
  const setLocale = useSetLocale();
  const t = useT();

  return (
    <div className="flex items-center gap-1" aria-label={t("lang.switchTo")}>
      <button
        type="button"
        onClick={() => setLocale("en")}
        aria-pressed={locale === "en"}
        title="English"
        className={`rounded-md px-1.5 py-1 text-base leading-none transition-opacity ${
          locale === "en" ? "opacity-100" : "opacity-40 hover:opacity-70"
        }`}
      >
        🇺🇸
      </button>
      <button
        type="button"
        onClick={() => setLocale("es")}
        aria-pressed={locale === "es"}
        title="Español"
        className={`rounded-md px-1.5 py-1 text-base leading-none transition-opacity ${
          locale === "es" ? "opacity-100" : "opacity-40 hover:opacity-70"
        }`}
      >
        🇪🇸
      </button>
    </div>
  );
}
