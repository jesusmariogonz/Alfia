import Link from "next/link";
import { getServerLocale, getServerT } from "@/i18n/server";

export async function PulsoHero() {
  const locale = await getServerLocale();
  const t = await getServerT();

  const HORIZONTES = [
    { label: t("horizon.swing.label"), desc: t("horizon.swing.desc"), href: "/swing" },
    { label: t("horizon.position.label"), desc: t("horizon.position.desc"), href: "/position" },
    { label: t("horizon.longTerm.label"), desc: t("horizon.longTerm.desc"), href: "/long-term" },
  ];

  const PERIODICAS = [
    { label: t("periodic.weeklyOutlook"), href: "/weekly-outlook" },
    { label: t("periodic.weeklyReview"), href: "/weekly-review" },
    { label: t("periodic.monthlyReview"), href: "/monthly-review" },
    { label: t("periodic.economiaSemanal"), href: "/economia-semanal" },
    { label: t("periodic.loQueSeEspera"), href: "/lo-que-se-espera" },
  ];

  const fecha = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="flex flex-col items-center gap-6 border-b border-border pb-10 pt-4 text-center">
      <span className="rounded-full border border-green-bright/30 bg-green-bright/10 px-4 py-1.5 font-data text-xs uppercase tracking-widest text-green-bright">
        {t("home.marketPulse")} · {fecha}
      </span>
      <h1 className="max-w-2xl font-display text-4xl font-semibold leading-[1.05] tracking-tight text-text md:text-5xl">
        {t("home.heroTitle1")} <span className="text-brand-gradient">{t("home.heroTitle2")}</span>
      </h1>
      <p className="max-w-xl text-sm leading-relaxed text-text-muted">
        {t("home.heroDesc")}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {HORIZONTES.map((h) => (
          <Link
            key={h.label}
            href={h.href}
            className="rounded-full border border-green-bright/30 bg-surface-2 px-4 py-2 text-xs text-text-muted transition-colors hover:border-green-bright hover:text-text"
          >
            <span className="font-medium text-green-bright">{h.label}</span>
            <span className="ml-1.5">{h.desc}</span>
          </Link>
        ))}
        <Link
          href="/screener"
          className="rounded-full bg-green-bright px-5 py-2 text-xs font-semibold text-bg shadow-[0_8px_24px_-8px_var(--green-bright)] hover:opacity-90"
        >
          {t("home.screenerArrow")}
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {PERIODICAS.map((p) => (
          <Link
            key={p.label}
            href={p.href}
            className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-text-muted transition-colors hover:border-green-bright hover:text-text"
          >
            {p.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
