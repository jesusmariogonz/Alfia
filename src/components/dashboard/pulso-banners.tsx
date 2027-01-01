import Link from "next/link";
import { getServerT } from "@/i18n/server";

export async function PulsoBanners() {
  const t = await getServerT();

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Link
        href="/research"
        className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5 transition-colors hover:bg-surface-2"
      >
        <span className="text-xs font-medium uppercase tracking-wide text-gold">
          {t("banner.aqr.kicker")}
        </span>
        <p className="font-display text-lg font-semibold text-text">AQR</p>
        <p className="text-sm text-text-muted">{t("banner.aqr.desc")}</p>
        <span className="mt-auto text-sm font-medium text-green-bright">
          {t("banner.aqr.cta")}
        </span>
      </Link>

      <Link
        href="/research/bitacora"
        className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5 transition-colors hover:bg-surface-2"
      >
        <span className="text-xs font-medium uppercase tracking-wide text-green-bright">
          {t("banner.trading.kicker")}
        </span>
        <p className="font-display text-lg font-semibold text-text">{t("banner.trading.title")}</p>
        <p className="text-sm text-text-muted">{t("banner.trading.desc")}</p>
        <span className="mt-auto text-sm font-medium text-green-bright">
          {t("banner.trading.cta")}
        </span>
      </Link>
    </div>
  );
}
